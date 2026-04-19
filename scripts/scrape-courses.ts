/**
 * One-shot scraper: idiscgolf.cz → DB
 * Run with: pnpm tsx scripts/scrape-courses.ts
 *
 * Strategy:
 * 1. Fetch course list from idiscgolf.cz/hriste
 * 2. For each course, fetch detail page for layouts and hole data
 * 3. Enrich with OSM Overpass API for GPS coordinates
 * 4. Upsert all data into our PostgreSQL DB
 */

import "dotenv/config";
import axios from "axios";
import * as cheerio from "cheerio";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const BASE = "https://idiscgolf.cz";
const DELAY = 600;
const IDISC_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
  "Accept-Language": "cs-CZ,cs;q=0.9,en;q=0.8",
  Referer: `${BASE}/hriste`,
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastNominatimCallAt = 0;

type OSMCourse = { lat: number; lng: number; osmId: string };
type CourseRef = { url: string; name: string; idiscId: string };
type Coords = { lat: number; lng: number; osmId?: string };

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

async function fetchOsmCourses(): Promise<Map<string, OSMCourse>> {
  console.log("Fetching Czech disc golf courses from OpenStreetMap…");
  const query = `
    [out:json][timeout:60];
    area["ISO3166-1"="CZ"]["admin_level"="2"]->.cz;
    (
      node["leisure"="disc_golf_course"](area.cz);
      way["leisure"="disc_golf_course"](area.cz);
      relation["leisure"="disc_golf_course"](area.cz);
    );
    out center;
  `;
  const map = new Map<string, OSMCourse>();

  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await axios.post(endpoint, query, {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        timeout: 90000,
      });

      const elements = Array.isArray(res.data?.elements) ? res.data.elements : [];
      for (const el of elements) {
        const name: string = el.tags?.name ?? el.tags?.["name:cs"] ?? "";
        if (!name) continue;
        const lat: number = el.lat ?? el.center?.lat;
        const lng: number = el.lon ?? el.center?.lon;
        if (!lat || !lng) continue;
        map.set(name.toLowerCase().trim(), { lat, lng, osmId: `${el.type}/${el.id}` });
      }

      if (map.size > 0) {
        console.log(`OSM endpoint OK: ${endpoint}`);
        break;
      }
    } catch (error) {
      console.warn(`OSM endpoint failed: ${endpoint} (${String(error)})`);
    }
  }

  console.log(`OSM: found ${map.size} courses`);
  return map;
}

async function fetchCourseList(): Promise<{ url: string; name: string }[]> {
  console.log("Fetching course list from idiscgolf.cz…");
  const courses: { url: string; name: string }[] = [];

  const res = await axios.get(`${BASE}/hriste`, { timeout: 20000, headers: IDISC_HEADERS });
  const $ = cheerio.load(res.data);

  $("a[href*='/hriste/detail/']").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    if (!href.match(/\/hriste\/detail\/\d+/)) return;

    const absoluteUrl = href.startsWith("http") ? href : `${BASE}${href}`;
    const name = $(el).text().replace(/\s+/g, " ").trim();
    if (!name) return;

    courses.push({ url: absoluteUrl, name });
  });

  const unique = courses.filter((c, i, arr) => arr.findIndex((x) => x.url === c.url) === i);
  console.log(`idiscgolf.cz: found ${unique.length} courses`);
  return unique;
}

type HoleData = { number: number; par: number; name?: string };
type LayoutData = { name: string; holes: HoleData[] };

function inCzBounds(lat: number, lng: number) {
  return lat >= 48 && lat <= 52.5 && lng >= 12 && lng <= 19.5;
}

function parseDecimalGps(raw: string): { lat: number; lng: number } | undefined {
  const cleaned = safeDecode(raw)
    .replace(/[+]/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

  const matches = cleaned.matchAll(/(-?\d{1,2}[.,]\d+)\s*[,; ]+\s*(-?\d{1,2}[.,]\d+)/g);

  for (const match of matches) {
    const a = Number(match[1].replace(",", "."));
    const b = Number(match[2].replace(",", "."));
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;

    if (inCzBounds(a, b)) return { lat: a, lng: b };
    if (inCzBounds(b, a)) return { lat: b, lng: a };
  }

  return undefined;
}

function parseCzGps(raw: string): { lat: number; lng: number } | undefined {
  const cleaned = safeDecode(raw)
    .replace(/[+]/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

  const match = cleaned.match(/(-?\d+[.,]\d+)\s*°?\s*([NSSJ])\s*[,; ]+\s*(-?\d+[.,]\d+)\s*°?\s*([EWVZ])/i);
  if (!match) return undefined;

  let lat = Number(match[1].replace(",", "."));
  let lng = Number(match[3].replace(",", "."));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;

  const latHem = match[2].toUpperCase();
  const lngHem = match[4].toUpperCase();

  if (latHem === "J") lat = -Math.abs(lat);
  else lat = Math.abs(lat);

  if (lngHem === "W" || lngHem === "Z") lng = -Math.abs(lng);
  else lng = Math.abs(lng);

  return { lat, lng };
}

function extractCoordsFromHtml(html: string): { lat: number; lng: number } | undefined {
  const mapQuery = html.match(/(?:google\.com\/maps[^"'\s]*[?&](?:q|ll|sll)=)([^"'\s]+)/i)?.[1];
  if (mapQuery) {
    const parsed = parseDecimalGps(mapQuery) ?? parseCzGps(mapQuery);
    if (parsed) return parsed;
  }

  const smap = html.match(/SMap\.Coords\s*\(\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,2}\.\d+)\s*\)/i);
  if (smap) {
    const lat = Number(smap[1]);
    const lng = Number(smap[2]);
    if (inCzBounds(lat, lng)) return { lat, lng };
  }

  return parseDecimalGps(html);
}

function extractIdiscId(url: string): string {
  const id = url.match(/\/hriste\/detail\/(\d+)/)?.[1];
  if (id) return id;
  return url.replace(BASE + "/hriste/", "").replace(/\/$/, "");
}

function normalizeName(name: string) {
  return name.toLowerCase()
    .replace(/disc.?golf/gi, "")
    .replace(/h\u0159i\u0161t\u011b|hriste|park|course|kurz/gi, "")
  .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeName(name: string): string[] {
  return normalizeName(name)
    .split(" ")
    .filter((t) => t.length > 2);
}

function findBestOsmMatch(name: string, osmEntries: Array<[string, OSMCourse]>): OSMCourse | undefined {
  const target = normalizeName(name);
  const targetTokens = tokenizeName(name);
  if (!target || targetTokens.length === 0) return undefined;

  let bestScore = 0;
  let best: OSMCourse | undefined;

  for (const [osmName, osmData] of osmEntries) {
    const normalizedOsm = normalizeName(osmName);
    if (!normalizedOsm) continue;

    if (normalizedOsm === target) return osmData;

    let score = 0;
    if (normalizedOsm.includes(target) || target.includes(normalizedOsm)) {
      score = Math.max(score, 0.75);
    }

    const osmTokens = tokenizeName(osmName);
    const union = new Set([...targetTokens, ...osmTokens]);
    if (union.size > 0) {
      const common = targetTokens.filter((token) => osmTokens.includes(token)).length;
      score = Math.max(score, common / union.size);
    }

    if (score > bestScore) {
      bestScore = score;
      best = osmData;
    }
  }

  return bestScore >= 0.6 ? best : undefined;
}

async function fetchCourseDetail(url: string): Promise<{ description?: string; layouts: LayoutData[]; coords?: { lat: number; lng: number } }> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await axios.get(url, { timeout: 15000, headers: IDISC_HEADERS });
      const $ = cheerio.load(res.data);
      const layouts: LayoutData[] = [];

      const description = $("meta[name='description']").attr("content") ??
        $(".course-description, .popis").first().text().trim() ?? undefined;

      const gpsHref = $("#lblGpsLocation a").attr("href") ?? "";
      const gpsText = $("#lblGpsLocation").text().trim();
      const html = $.html();
      const htmlGpsMatch = html.match(/google\.com\/maps\?q=([^'"\s]+)/i)?.[1] ?? "";
      const coords =
        parseCzGps(gpsHref) ??
        parseDecimalGps(gpsHref) ??
        parseCzGps(gpsText) ??
        parseDecimalGps(gpsText) ??
        parseCzGps(htmlGpsMatch) ??
        parseDecimalGps(htmlGpsMatch) ??
        extractCoordsFromHtml(html);

      $(".layout, .mapa, [class*='layout'], [class*='course-map']").each((_, section) => {
        const rawName = $(section).find("h2, h3, .layout-name").first().text().trim();
        const name = rawName || "Standard";
        const holes: HoleData[] = [];

        $(section).find("tr, .hole, [class*='hole']").each((_, row) => {
          const cells = $(row).find("td");
          if (cells.length >= 2) {
            const numText = $(cells[0]).text().trim().replace(/\D/g, "");
            const parText = $(cells[1]).text().trim().replace(/\D/g, "");
            const num = parseInt(numText);
            const par = parseInt(parText);
            if (!isNaN(num) && !isNaN(par) && par >= 2 && par <= 7) {
              holes.push({ number: num, par });
            }
          }
        });

        if (holes.length > 0) layouts.push({ name, holes });
      });

      if (layouts.length === 0) {
        const holes: HoleData[] = [];
        $("table tr").each((_, row) => {
          const cells = $(row).find("td");
          const numText = $(cells[0]).text().trim();
          const parText = $(cells.length > 2 ? cells[2] : cells[1]).text().trim();
          const num = parseInt(numText);
          const par = parseInt(parText);
          if (!isNaN(num) && !isNaN(par) && num >= 1 && num <= 30 && par >= 2 && par <= 7) {
            holes.push({ number: num, par });
          }
        });
        if (holes.length > 0) layouts.push({ name: "Standard", holes });
      }

      if (layouts.length === 0) {
        const text = $("body").text();
        const holeMatch = text.match(/(\d+)\s*(?:jamek|holes|d\u00edrek)/i);
        const holeCount = holeMatch ? parseInt(holeMatch[1]) : 18;
        const holes: HoleData[] = Array.from({ length: holeCount }, (_, i) => ({ number: i + 1, par: 3 }));
        layouts.push({ name: "Standard", holes });
      }

      return { description: description || undefined, layouts, coords };
    } catch (e) {
      const status = axios.isAxiosError(e) ? e.response?.status : undefined;
      if (status === 403 && attempt < 3) {
        await sleep(1000 * attempt);
        continue;
      }
      console.warn(`  Failed to fetch ${url}: ${e}`);
      return { layouts: [{ name: "Standard", holes: Array.from({ length: 18 }, (_, i) => ({ number: i + 1, par: 3 })) }] };
    }
  }

  return { layouts: [{ name: "Standard", holes: Array.from({ length: 18 }, (_, i) => ({ number: i + 1, par: 3 })) }] };
}

async function geocodeCourse(name: string): Promise<{ lat: number; lng: number } | undefined> {
  const elapsed = Date.now() - lastNominatimCallAt;
  if (elapsed < 1300) {
    await sleep(1300 - elapsed);
  }

  try {
    lastNominatimCallAt = Date.now();
    const query = `${name} disc golf Czechia`;
    const res = await axios.get("https://nominatim.openstreetmap.org/search", {
      params: {
        format: "jsonv2",
        limit: 1,
        countrycodes: "cz",
        q: query,
      },
      headers: {
        "User-Agent": "udisc-course-scraper/1.0",
        "Accept-Language": "cs,en;q=0.8",
      },
      timeout: 15000,
    });

    const first = Array.isArray(res.data) ? res.data[0] : undefined;
    if (!first?.lat || !first?.lon) return undefined;

    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    return { lat, lng };
  } catch {
    return undefined;
  }
}

function resolveCoords(
  name: string,
  detailCoords: { lat: number; lng: number } | undefined,
  osmCourses: Map<string, OSMCourse>,
  osmByNormalized: Map<string, OSMCourse>,
  osmEntries: Array<[string, OSMCourse]>,
): Coords | undefined {
  if (detailCoords) {
    return { lat: detailCoords.lat, lng: detailCoords.lng };
  }

  const normalizedName = normalizeName(name);
  const osmDirect = osmCourses.get(name.toLowerCase().trim());
  if (osmDirect) {
    return { lat: osmDirect.lat, lng: osmDirect.lng, osmId: osmDirect.osmId };
  }

  const osmNormalized = osmByNormalized.get(normalizedName);
  if (osmNormalized) {
    return { lat: osmNormalized.lat, lng: osmNormalized.lng, osmId: osmNormalized.osmId };
  }

  const osmFuzzy = findBestOsmMatch(name, osmEntries);
  if (osmFuzzy) {
    return { lat: osmFuzzy.lat, lng: osmFuzzy.lng, osmId: osmFuzzy.osmId };
  }

  return undefined;
}

async function saveCourse(courseRef: CourseRef, detail: { description?: string; layouts: LayoutData[] }, coords: Coords) {
  const holeCount = detail.layouts[0]?.holes.length;
  const legacyIdiscId = `detail/${courseRef.idiscId}`;

  const existingByIdisc = await prisma.course.findFirst({
    where: {
      OR: [
        { idiscId: courseRef.idiscId },
        { idiscId: legacyIdiscId },
      ],
    },
  });

  let safeOsmId = coords.osmId;
  if (safeOsmId) {
    const existingByOsm = await prisma.course.findUnique({ where: { osmId: safeOsmId } });
    if (existingByOsm && (!existingByIdisc || existingByOsm.id !== existingByIdisc.id)) {
      // Keep distinct iDisc courses separate when OSM match is ambiguous.
      safeOsmId = undefined;
    }
  }

  const course = existingByIdisc
    ? await prisma.course.update({
        where: { id: existingByIdisc.id },
        data: {
          name: courseRef.name,
          description: detail.description,
          latitude: coords.lat,
          longitude: coords.lng,
          holeCount,
          osmId: safeOsmId ?? existingByIdisc.osmId ?? null,
        },
      })
    : await prisma.course.create({
        data: {
          name: courseRef.name,
          description: detail.description,
          latitude: coords.lat,
          longitude: coords.lng,
          idiscId: courseRef.idiscId,
          holeCount,
          ...(safeOsmId ? { osmId: safeOsmId } : {}),
        },
      });

  for (const layoutData of detail.layouts) {
    const existingLayout = await prisma.layout.findFirst({
      where: { courseId: course.id, name: layoutData.name },
    });

    if (!existingLayout) {
      await prisma.layout.create({
        data: {
          courseId: course.id,
          name: layoutData.name,
          holeCount: layoutData.holes.length,
          source: "idiscgolf",
          holes: {
            create: layoutData.holes.map((h) => ({
              number: h.number,
              par: h.par,
              name: h.name,
            })),
          },
        },
      });
    }
  }
}

async function main() {
  console.log("=== idiscgolf.cz scraper ===\n");

  const [osmCourses, courseList] = await Promise.all([
    fetchOsmCourses(),
    fetchCourseList(),
  ]);

  const osmByNormalized = new Map<string, OSMCourse>();
  for (const [osmName, osmData] of osmCourses) {
    const key = normalizeName(osmName);
    if (!key || osmByNormalized.has(key)) continue;
    osmByNormalized.set(key, osmData);
  }

  const osmEntries = Array.from(osmCourses.entries());

  const courseRefs: CourseRef[] = courseList
    .map((c) => ({ ...c, idiscId: extractIdiscId(c.url) }))
    .filter((c) => !!c.idiscId && !!c.name);

  let created = 0;
  let skipped = 0;
  const retryQueue: CourseRef[] = [];

  for (const courseRef of courseRefs) {
    console.log(`Processing: ${courseRef.name}`);
    const detail = await fetchCourseDetail(courseRef.url);
    await sleep(DELAY);

    const coords = resolveCoords(courseRef.name, detail.coords, osmCourses, osmByNormalized, osmEntries);
    if (!coords) {
      retryQueue.push(courseRef);
      continue;
    }

    await saveCourse(courseRef, detail, coords);
    created++;
    console.log(`  ✓ Saved with ${detail.layouts.length} layout(s)`);
  }

  if (retryQueue.length > 0) {
    console.log(`\nRetry pass with geocoding (${retryQueue.length} remaining)...`);
  }

  for (const courseRef of retryQueue) {
    console.log(`Retrying: ${courseRef.name}`);
    const detail = await fetchCourseDetail(courseRef.url);
    await sleep(DELAY * 2);

    let coords = resolveCoords(courseRef.name, detail.coords, osmCourses, osmByNormalized, osmEntries);
    if (!coords) {
      const nominatim = await geocodeCourse(courseRef.name);
      if (nominatim) {
        coords = { lat: nominatim.lat, lng: nominatim.lng };
      }
    }

    if (!coords) {
      console.log("  No coordinates found - skipping");
      skipped++;
      continue;
    }

    await saveCourse(courseRef, detail, coords);
    created++;
    console.log(`  ✓ Saved on retry with ${detail.layouts.length} layout(s)`);
  }

  console.log(`\nDone. Created/updated: ${created}, skipped: ${skipped}`);
  await prisma.$disconnect();
  await pool.end();
}

main().catch((e) => { console.error(e); process.exit(1); });

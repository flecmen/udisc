import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, hashMock } = vi.hoisted(() => ({
    prismaMock: {
        user: {
            findFirst: vi.fn(),
            create: vi.fn(),
            findMany: vi.fn(),
        },
    },
    hashMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
    prisma: prismaMock,
}));

vi.mock("bcryptjs", () => ({
    default: {
        hash: hashMock,
    },
}));

import { GET, POST } from "@/app/api/users/route";

function makePostRequest(body: unknown) {
    return new NextRequest("http://localhost:3000/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
}

describe("/api/users route", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("returns 400 for invalid registration payload", async () => {
        const res = await POST(
            makePostRequest({
                username: "ab",
                firstName: "",
                lastName: "Flek",
                email: "not-an-email",
                password: "123",
            }),
        );

        const data = await res.json();

        expect(res.status).toBe(400);
        expect(data.error).toBeDefined();
        expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
    });

    it("returns 409 when username or email already exists", async () => {
        prismaMock.user.findFirst.mockResolvedValue({ id: "existing-user" });

        const res = await POST(
            makePostRequest({
                username: "flecmen",
                firstName: "David",
                lastName: "Flek",
                email: "davidovkyflekovky@gmail.com",
                password: "P@ssw0rd",
            }),
        );

        const data = await res.json();

        expect(res.status).toBe(409);
        expect(data.error).toBe("Username or email already taken");
        expect(prismaMock.user.create).not.toHaveBeenCalled();
    });

    it("creates user and returns 201 for valid registration", async () => {
        prismaMock.user.findFirst.mockResolvedValue(null);
        hashMock.mockResolvedValue("hashed-password");
        prismaMock.user.create.mockResolvedValue({
            id: "new-user",
            username: "flecmen",
            firstName: "David",
            lastName: "Flek",
            email: "davidovkyflekovky@gmail.com",
        });

        const res = await POST(
            makePostRequest({
                username: "flecmen",
                firstName: "David",
                lastName: "Flek",
                email: "davidovkyflekovky@gmail.com",
                password: "P@ssw0rd",
            }),
        );

        const data = await res.json();

        expect(res.status).toBe(201);
        expect(data).toEqual({
            id: "new-user",
            username: "flecmen",
            firstName: "David",
            lastName: "Flek",
            email: "davidovkyflekovky@gmail.com",
        });
        expect(prismaMock.user.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    username: "flecmen",
                    email: "davidovkyflekovky@gmail.com",
                    passwordHash: "hashed-password",
                }),
            }),
        );
    });

    it("returns JSON 500 when registration fails unexpectedly", async () => {
        prismaMock.user.findFirst.mockRejectedValue(new Error("database unavailable"));

        const res = await POST(
            makePostRequest({
                username: "flecmen",
                firstName: "David",
                lastName: "Flek",
                email: "davidovkyflekovky@gmail.com",
                password: "P@ssw0rd",
            }),
        );

        const data = await res.json();

        expect(res.status).toBe(500);
        expect(data.error).toBe("Registration failed");
    });

    it("returns JSON 500 for GET when user search fails", async () => {
        prismaMock.user.findMany.mockRejectedValue(new Error("database unavailable"));

        const res = await GET(new NextRequest("http://localhost:3000/api/users?q=da"));
        const data = await res.json();

        expect(res.status).toBe(500);
        expect(data.error).toBe("Failed to fetch users");
    });
});
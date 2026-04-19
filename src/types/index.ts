export type ScoreDisplay = "E" | `+${number}` | `-${number}`;

export function formatScore(strokes: number, par: number): ScoreDisplay {
  const diff = strokes - par;
  if (diff === 0) return "E";
  if (diff > 0) return `+${diff}`;
  return `-${Math.abs(diff)}` as `-${number}`;
}

export type PlayerScore = {
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  holeScores: Record<number, number>;
  total: number;
  totalPar: number;
};

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      username: string;
      firstName: string;
      lastName: string;
      email?: string | null;
      image?: string | null;
    };
  }
}

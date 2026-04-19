"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";

type Session = {
  user: { id: string; username: string; firstName: string; lastName: string; email?: string };
};

export default function ProfilePage() {
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then(setSession);
  }, []);

  const user = session?.user;

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <h1 className="text-xl font-bold text-gray-900 mb-6">Profile</h1>

      {user && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center text-2xl">
              🥏
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                {user.firstName} {user.lastName}
              </h2>
              <p className="text-gray-500">@{user.username}</p>
            </div>
          </div>

          {user.email && (
            <div className="border-t pt-4">
              <div className="text-xs text-gray-400 mb-1">Email</div>
              <div className="text-sm text-gray-700">{user.email}</div>
            </div>
          )}

          <div className="border-t pt-4">
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="w-full py-3 bg-red-50 text-red-600 font-semibold rounded-xl active:bg-red-100 touch-manipulation"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

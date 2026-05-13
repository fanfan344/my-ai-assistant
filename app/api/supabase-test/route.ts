import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Missing Supabase env vars. Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local",
        },
        { status: 400 },
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const { error } = await supabase.from("health_checks").insert({
      message: "connection-ok",
    });

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          message: "Supabase connected, but write failed.",
          error: error.message,
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Supabase connection and write test succeeded.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: "Unexpected error when testing Supabase connection.",
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}

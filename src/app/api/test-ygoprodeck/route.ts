import { NextResponse } from "next/server";

export async function GET() {
  try {
    const url = "https://db.ygoprodeck.com/api/v7/cardinfo.php?name=Dark%20Magician";
    const res = await fetch(url, {
      headers: {
        "User-Agent": "YGO-Events/1.0",
        "Accept": "application/json",
      },
    });
    const body = await res.text();
    return NextResponse.json({
      status: res.status,
      statusText: res.statusText,
      bodyPreview: body.slice(0, 500),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Unknown error" },
      { status: 500 }
    );
  }
}
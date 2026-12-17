import { NextResponse } from "next/server"
import { createServerClient } from "../../../../lib/supabaseServerClient"
import { safeErrorInfo } from '../../../../lib/logSafe';
import { fetchPublicPositions } from '../../../../lib/positions/publicPositions';

export async function GET(req: Request) {
  try {
    const supabase = createServerClient()
    const { searchParams } = new URL(req.url)
    const slug = searchParams.get("slug")
    const { data, error } = await fetchPublicPositions(supabase, slug)

    if (error) {
      console.error("Supabase error:", safeErrorInfo(error))
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ positions: data }, { status: 200 })
  } catch (e) {
    console.error("API error:", safeErrorInfo(e))
    return NextResponse.json(
      { error: "Erreur serveur interne" },
      { status: 500 }
    )
  }
}
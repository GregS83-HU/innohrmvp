// src/app/jobs/[slug]/page.tsx
import PositionsList from "./PositionList";
import { Analytics } from "@vercel/analytics/next"
import { Metadata } from 'next'
import { safeErrorInfo } from '../../../../../lib/logSafe';
import { createServerClient } from '../../../../../lib/supabaseServerClient';
import { fetchPublicPositions } from '../../../../../lib/positions/publicPositions';

type Position = {
  id: number;
  position_name: string;
  position_description: string;
  position_description_detailed: string;
  company?: {
    company_logo?: string;
    company_name?: string;
    slug?: string;
  };
};

type ApiResponse = { positions?: Position[] };

// Generate dynamic metadata for better SEO
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  // Use the company's real name, not its URL slug ("Jobs at demo").
  let companyName = slug;
  try {
    const supabase = createServerClient();
    const { data } = await supabase.from('company').select('company_name').eq('slug', slug).maybeSingle();
    if (data?.company_name) companyName = data.company_name;
  } catch {
    // fall back to the slug
  }

  return {
    title: `${companyName} – állásajánlatok | HRInno`,
    description: `${companyName} nyitott pozíciói. Jelentkezzen online.`,
    openGraph: {
      title: `${companyName} – állásajánlatok`,
      description: `${companyName} nyitott pozíciói`,
    },
  }
}

export default async function JobPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let positions: Position[] = [];

  try {
    const { data, error } = await fetchPublicPositions(createServerClient(), slug);
    if (error) {
      console.error('Failed to load positions:', safeErrorInfo(error));
    } else {
      positions = (data ?? []) as unknown as Position[];
    }
  } catch (err) {
    console.error('Error fetching positions:', safeErrorInfo(err));
    // Continue with empty array; the list loads them in the browser
  }

  return (
    <>
      {/* Remove the main wrapper with fixed max-width and padding */}
      <PositionsList initialPositions={positions} companySlug={slug} />
      <Analytics />
    </>
  );
}
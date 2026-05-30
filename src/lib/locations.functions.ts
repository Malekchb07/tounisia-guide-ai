import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type LocationCategory =
  | "museum"
  | "historical_site"
  | "monument"
  | "beach"
  | "hotel"
  | "restaurant"
  | "cultural_center"
  | "tourist_attraction";

export type LocationRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  historical_info: string | null;
  category: LocationCategory;
  latitude: number;
  longitude: number;
  images: string[];
  opening_hours: string | null;
  city: string;
  country: string;
};

const SELECT =
  "id,slug,title,description,historical_info,category,latitude,longitude,images,opening_hours,city,country";

export const listLocations = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("locations")
    .select(SELECT)
    .order("title", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as LocationRow[];
});

export const getLocationBySlug = createServerFn({ method: "POST" })
  .inputValidator(z.object({ slug: z.string().min(1).max(120) }))
  .handler(async ({ data }) => {
    const { data: row, error } = await supabaseAdmin
      .from("locations")
      .select(SELECT)
      .eq("slug", data.slug)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (row ?? null) as LocationRow | null;
  });

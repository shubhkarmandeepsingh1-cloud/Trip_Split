import { NextResponse } from "next/server";

export async function GET() {
  const hasMaptiler = Boolean(process.env.MAPTILER_API_KEY?.trim());

  if (hasMaptiler) {
    return NextResponse.json({
      provider: "maptiler",
      tileUrlLight: "/api/maps/tiles/streets-v2/{z}/{x}/{y}.png",
      tileUrlDark: "/api/maps/tiles/streets-v2-dark/{z}/{x}/{y}.png",
      attribution:
        '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
      maxZoom: 19,
    });
  }

  return NextResponse.json({
    provider: "osm-fallback",
    tileUrlLight: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    tileUrlDark:
      "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; CARTO',
    maxZoom: 19,
  });
}

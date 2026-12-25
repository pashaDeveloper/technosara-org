import HomeContent from "@/components/home/HomeContent";

const base = process.env.NEXT_PUBLIC_BASE_URL || "/api";
const api = new URL(base, process.env.SERVER_URL || "http://localhost:8080").href.replace(/\/$/, "");

async function getHomeData(path) {
  try {
    const response = await fetch(api + path, {
      cache: "no-store",
      signal: AbortSignal.timeout(1800),
    });
    if (response.ok) return await response.json();
  } catch {
    // Let the client retry if the API was unreachable during server rendering.
  }
  return null;
}

export default async function Home() {
  const [slider, services] = await Promise.all([
    getHomeData("/slider"),
    getHomeData("/home-services"),
  ]);
  return (
    <HomeContent
      slider={Array.isArray(slider?.slides) ? slider : null}
      services={Array.isArray(services?.items) ? services.items : null}
    />
  );
}

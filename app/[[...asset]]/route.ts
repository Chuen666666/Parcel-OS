import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

const mediaTypes: Record<string, string> = {
  "index.html": "text/html; charset=utf-8",
  "parcels/index.html": "text/html; charset=utf-8",
  "styles.css": "text/css; charset=utf-8",
  "landing.css": "text/css; charset=utf-8",
  "i18n.js": "text/javascript; charset=utf-8",
  "app.js": "text/javascript; charset=utf-8",
  "notices.js": "text/javascript; charset=utf-8",
  "screenshot-import.js": "text/javascript; charset=utf-8",
  "cloud.js": "text/javascript; charset=utf-8",
  "auth.js": "text/javascript; charset=utf-8",
  "firebase-config.js": "text/javascript; charset=utf-8",
  "manifest.webmanifest": "application/manifest+json",
  "icon-192.png": "image/png",
  "icon-512.png": "image/png",
};

const ocrMediaTypes: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".gz": "application/gzip",
  ".txt": "text/plain; charset=utf-8",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ asset?: string[] }> },
) {
  const { asset = [] } = await context.params;
  const path = asset.join("/");
  const name = path === "parcels" ? "parcels/index.html" : path || "index.html";
  const isOcrAsset =
    asset.length === 2 &&
    asset[0] === "ocr-assets" &&
    /^[a-z\d._-]+\.(?:js|gz|txt)$/i.test(asset[1]);
  const contentType = isOcrAsset
    ? ocrMediaTypes[extname(name)]
    : Object.hasOwn(mediaTypes, name)
      ? mediaTypes[name]
      : undefined;
  if (!contentType) return new Response("Not found", { status: 404 });
  const contents = await readFile(join(process.cwd(), "site", name)).catch(
    (error) => {
      if (error.code === "ENOENT") return undefined;
      throw error;
    },
  );
  if (!contents) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(contents), {
    headers: { "content-type": contentType },
  });
}

/**
 * Demo seed for the Sri Gurukripa saree showcase: two catalogue trees (Silk and Handloom),
 * nested clusters, fourteen handwoven sarees with specifications, showcase cards and site
 * settings. Imagery is a small set of real CC-licensed saree photographs in
 * `scripts/seed-images/` (credits alongside them in `credits.json`), fed through the same
 * `uploadMedia` pipeline as CMS uploads so every stored variant and byte size is real.
 *
 *   npm run db:seed                 # idempotent: skips if content already exists
 *   npm run db:seed -- --reset      # wipes catalogue/content first
 *
 * The demo seed never deletes users: run `npm run admin:create` to make an account.
 */
import "./load-env";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closeDb, getDb } from "../src/lib/db";
import {
  media,
  nodeMedia,
  nodeRedirects,
  nodes,
  productProfiles,
  sessions,
  showcaseCards,
  siteSettings,
  trees,
} from "../src/lib/db/schema";
import { uploadMedia } from "../src/lib/services/media-service";

interface SeedImage {
  file: string;
  alt: string;
  title: string;
  artist: string;
  license: string;
  licenseUrl: string;
  sourcePage: string;
}

const seedDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "seed-images");

async function loadSeedImages(): Promise<Map<string, SeedImage>> {
  const raw = await readFile(path.join(seedDir, "credits.json"), "utf8");
  const list = JSON.parse(raw) as SeedImage[];
  return new Map(list.map((entry) => [entry.file.replace(/\.jpg$/i, ""), entry]));
}

async function resetContent() {
  const db = getDb();
  // Content tables only; users and sessions stay intact.
  await db.delete(nodeRedirects);
  await db.delete(nodeMedia);
  await db.delete(showcaseCards);
  await db.delete(productProfiles);
  await db.delete(nodes);
  await db.delete(trees);
  await db.delete(siteSettings);
  await db.delete(media);
  void sessions;
}

async function main() {
  const reset = process.argv.includes("--reset");
  const db = getDb();

  if (reset) {
    console.log("Resetting catalogue and content (users are kept)...");
    await resetContent();
  } else {
    const existing = await db.select({ id: trees.id }).from(trees).limit(1);
    if (existing[0]) {
      console.log("Content already exists. Use `npm run db:seed -- --reset` to replace it.");
      return;
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  Media: real saree photographs, processed by the upload pipeline so     */
  /*  widths, WebP variants and byte sizes match anything uploaded in the CMS */
  /* ---------------------------------------------------------------------- */
  console.log("Uploading and processing saree photographs...");
  const credit = await loadSeedImages();
  const mediaIds = new Map<string, string>();
  for (const key of credit.keys()) {
    const entry = credit.get(key)!;
    const bytes = await readFile(path.join(seedDir, entry.file));
    const uploaded = await uploadMedia({
      bytes,
      filename: entry.file,
      mimeType: "image/jpeg",
      altText: entry.alt,
    });
    mediaIds.set(key, uploaded.id);
  }
  const img = (key: string) => {
    const id = mediaIds.get(key);
    if (!id) throw new Error(`Seed image not found: ${key}`);
    return id;
  };
  console.log(`  ${mediaIds.size} images uploaded with generated variants.`);

  /* ---------------------------------------------------------------------- */
  /*  Trees                                                                  */
  /* ---------------------------------------------------------------------- */
  const [silkTree, handloomTree] = await db
    .insert(trees)
    .values([
      {
        name: "Silk",
        slug: "silk",
        description:
          "Banarasi brocades, Kanchipuram zari and feather-light Chanderi — heirlooms woven in pure silk for weddings, festivals and the days you want to remember.",
        position: 0,
      },
      {
        name: "Handloom",
        slug: "handloom",
        description:
          "Jamdani, Bandhani and soft cottons from the handlooms of Bengal, Kutch and Tamil Nadu — breathable, everyday six yards with a story in every thread.",
        position: 1,
      },
    ])
    .returning();

  /* ---------------------------------------------------------------------- */
  /*  Silk tree: Banarasi (with a nested Bridal cluster), Kanchipuram,      */
  /*  and Chanderi & Swarnachari                                             */
  /* ---------------------------------------------------------------------- */
  const [banarasi, kanchipuram, chanderiSwarnachari] = await db
    .insert(nodes)
    .values([
      {
        treeId: silkTree!.id,
        parentId: null,
        kind: "cluster",
        name: "Banarasi",
        slug: "banarasi",
        description:
          "Woven in Varanasi on pit looms, these silks carry real zari brocade — floral jaals, elephant motifs and pallus made for the wedding mandap.",
        position: 0,
        coverMediaId: img("benaras-brocade"),
      },
      {
        treeId: silkTree!.id,
        parentId: null,
        kind: "cluster",
        name: "Kanchipuram",
        slug: "kanchipuram",
        description:
          "Temple-town silks with contrast borders and heavy gold zari. Koorai, heirloom Manthrakodi and cream classics for muhurtham mornings.",
        position: 1,
        coverMediaId: img("kanchipuram-cream"),
      },
      {
        treeId: silkTree!.id,
        parentId: null,
        kind: "cluster",
        name: "Chanderi & Swarnachari",
        slug: "chanderi-swarnachari",
        description:
          "Sheer Chanderi from Madhya Pradesh and jewel-toned Swarnachari from Bengal — lighter silks with painterly borders and brocade narratives.",
        position: 2,
        coverMediaId: img("chanderi-display"),
      },
    ])
    .returning();

  const [bridalBanarasi] = await db
    .insert(nodes)
    .values([
      {
        treeId: silkTree!.id,
        parentId: banarasi!.id,
        kind: "cluster",
        name: "Bridal Banarasi",
        slug: "bridal",
        description:
          "The grandest of the Banarasi weaves: dense kadhwa brocade, broad zari borders and pallus that hold their shape through the longest ceremonies.",
        position: 0,
        coverMediaId: img("banarasi-pallu"),
      },
    ])
    .returning();

  const silkProducts = await db
    .insert(nodes)
    .values([
      {
        treeId: silkTree!.id,
        parentId: bridalBanarasi!.id,
        kind: "product",
        name: "Kashi Brocade Bridal Saree",
        slug: "kashi-brocade-bridal-saree",
        description:
          "A deep purple Banarasi silk covered end to end in gold kadhwa brocade — elephants, parrots and flowering vines woven in real zari.\n\nCut with a broad, self-coloured border and a heavy pallu, it is made for the wedding mandap and for the albums that outlive us.",
        position: 0,
        isFeatured: true,
        coverMediaId: img("benaras-brocade"),
      },
      {
        treeId: silkTree!.id,
        parentId: banarasi!.id,
        kind: "product",
        name: "Banarasi Katan Silk Pallu Saree",
        slug: "banarasi-katan-silk-pallu-saree",
        description:
          "Pure Katan silk in a rich ruby red, with a statement pallu of fine gold zari butis and a jewelled border.\n\nLight enough to drape all day, with a matching unstitched blouse piece woven at the end.",
        position: 0,
        isFeatured: true,
        coverMediaId: img("banarasi-pallu"),
      },
      {
        treeId: silkTree!.id,
        parentId: kanchipuram!.id,
        kind: "product",
        name: "Koorai Pure Silk Saree",
        slug: "koorai-pure-silk-saree",
        description:
          "A traditional Koorai silk with a red, blue and gold checked body and a contrasting deep border — the classic Tamil bridal weave.\n\nWoven with mulberry silk thread and tested zari, finished with a traditional korvai join.",
        position: 0,
        isFeatured: true,
        coverMediaId: img("koorai-red"),
      },
      {
        treeId: silkTree!.id,
        parentId: kanchipuram!.id,
        kind: "product",
        name: "Kanchipuram Gold Zari Saree in Cream",
        slug: "kanchipuram-gold-zari-saree-cream",
        description:
          "An ivory Kanchipuram silk with a broad gold zari border and delicate butta motifs across the body.\n\nUnderstated and luminous — a favourite for engagements, temple visits and day-time receptions.",
        position: 1,
        isFeatured: true,
        coverMediaId: img("kanchipuram-cream"),
      },
      {
        treeId: silkTree!.id,
        parentId: kanchipuram!.id,
        kind: "product",
        name: "Manthrakodi Heirloom Saree",
        slug: "manthrakodi-heirloom-saree",
        description:
          "An orange and red Kerala Manthrakodi with a kasavu border, gold zari motifs and a tradition of being kept in a cane box for the bride's first day.\n\nShown folded with its rosary and minnu — a piece to be handed down, not worn out.",
        position: 2,
        coverMediaId: img("heirloom-orange"),
      },
      {
        treeId: silkTree!.id,
        parentId: chanderiSwarnachari!.id,
        kind: "product",
        name: "Chanderi Heritage Silk Saree",
        slug: "chanderi-heritage-silk-saree",
        description:
          "A sheer Chanderi silk from the weaving town of Madhya Pradesh, in a classic black and ivory with a red border.\n\nFeather-light with a soft glow, it travels in a palm-sized fold and drapes like a whisper.",
        position: 0,
        coverMediaId: img("chanderi-display"),
      },
      {
        treeId: silkTree!.id,
        parentId: chanderiSwarnachari!.id,
        kind: "product",
        name: "Swarnachari Green Silk Saree",
        slug: "swarnachari-green-silk-saree",
        description:
          "A forest green Swarnachari from Bengal, where the entire field is a tapestry of gold brocade figures and temple panels.\n\nA collector's saree — the sort people stop you in the street to ask about.",
        position: 1,
        isFeatured: true,
        coverMediaId: img("swarnachari-green"),
      },
    ])
    .returning();

  /* ---------------------------------------------------------------------- */
  /*  Handloom tree: Jamdani, Bandhani and Cotton & Checks                   */
  /* ---------------------------------------------------------------------- */
  const [jamdani, bandhani, cottonChecks] = await db
    .insert(nodes)
    .values([
      {
        treeId: handloomTree!.id,
        parentId: null,
        kind: "cluster",
        name: "Jamdani",
        slug: "jamdani",
        description:
          "Handwoven in Bengal, Jamdani is a discontinuous weft technique where motifs are woven one by one — a single saree can take a weaver months.",
        position: 0,
        coverMediaId: img("shapla-navy"),
      },
      {
        treeId: handloomTree!.id,
        parentId: null,
        kind: "cluster",
        name: "Bandhani",
        slug: "bandhani",
        description:
          "Tie-dye from Kutch and Rajasthan: thousands of tiny knots tied by hand, dyed, and untied to reveal dots that dance across the cloth.",
        position: 1,
        coverMediaId: img("bandhani-vermilion"),
      },
      {
        treeId: handloomTree!.id,
        parentId: null,
        kind: "cluster",
        name: "Cotton & Checks",
        slug: "cotton-checks",
        description:
          "Mulmul and handloom cottons, including the bold tiled checks of the South — soft, breathable sarees for every ordinary and extraordinary day.",
        position: 2,
        coverMediaId: img("pothys-check"),
      },
    ])
    .returning();

  const handloomProducts = await db
    .insert(nodes)
    .values([
      {
        treeId: handloomTree!.id,
        parentId: jamdani!.id,
        kind: "product",
        name: "Shapla Navy Jamdani Saree",
        slug: "shapla-navy-jamdani-saree",
        description:
          "A midnight navy Jamdani with fine white floral butis, finished with a woven striped pallu and a fringe of tassels.\n\nWoven in fine cotton-silk on a pit loom in Bengal — with the tiny knots and star motifs clearly visible on both faces.",
        position: 0,
        isFeatured: true,
        coverMediaId: img("shapla-navy"),
      },
      {
        treeId: handloomTree!.id,
        parentId: jamdani!.id,
        kind: "product",
        name: "Shapla Black Jamdani Saree",
        slug: "shapla-black-jamdani-saree",
        description:
          "Black and white Jamdani with large floral motifs woven in pale silver thread on a charcoal field.\n\nGraphic and modern, with a broad woven border and an unstitched blouse piece.",
        position: 1,
        coverMediaId: img("shapla-black"),
      },
      {
        treeId: handloomTree!.id,
        parentId: jamdani!.id,
        kind: "product",
        name: "Shapla Plum Jamdani Saree",
        slug: "shapla-plum-jamdani-saree",
        description:
          "A muted plum Jamdani with pale gold motifs and a deep wine pallu.\n\nSoft enough to wear for a long dinner, rich enough to carry a festive evening.",
        position: 2,
        coverMediaId: img("shapla-plum"),
      },
      {
        treeId: handloomTree!.id,
        parentId: bandhani!.id,
        kind: "product",
        name: "Indigo Bandhani Saree",
        slug: "indigo-bandhani-saree",
        description:
          "An indigo Bandhani with a gold dotted body, a vermilion pallu and a fine mustard border — a classic Kutch colour story.\n\nEach dot is tied by hand before dyeing, so no two pieces are identical.",
        position: 0,
        coverMediaId: img("bandhani-indigo"),
      },
      {
        treeId: handloomTree!.id,
        parentId: bandhani!.id,
        kind: "product",
        name: "Vermilion Bandhani Saree",
        slug: "vermilion-bandhani-saree",
        description:
          "A bright vermilion Bandhani with indigo and gold tie-dye bands across the pallu.\n\nCrisp gossamer cotton that opens up beautifully after the first wash and stays vivid for years.",
        position: 1,
        isFeatured: true,
        coverMediaId: img("bandhani-vermilion"),
      },
      {
        treeId: handloomTree!.id,
        parentId: cottonChecks!.id,
        kind: "product",
        name: "Mulmul Cotton Tie-Dye Saree",
        slug: "mulmul-cotton-tie-dye-saree",
        description:
          "A sunshine yellow mulmul cotton saree with red tie-dye bands and a matching striped pallu.\n\nMade from soft, airy mulmul that weighs almost nothing — the one you will reach for on a hot day.",
        position: 0,
        isFeatured: true,
        coverMediaId: img("mulmul-cotton"),
      },
      {
        treeId: handloomTree!.id,
        parentId: cottonChecks!.id,
        kind: "product",
        name: "Pothys Check Handloom Cotton Saree",
        slug: "pothys-check-handloom-cotton-saree",
        description:
          "A vivid multi-colour tiled check handloom cotton with a woven elephant and paisley border at the pallu.\n\nCrisp, cheerful and easy to drape — a South Indian everyday classic with a festive border.",
        position: 1,
        coverMediaId: img("pothys-check"),
      },
    ])
    .returning();

  /* ---------------------------------------------------------------------- */
  /*  Product profiles: the open-ended specification map                     */
  /* ---------------------------------------------------------------------- */
  const spec = (productId: string, sku: string, priceDisplay: string, specifications: Record<string, string>) => ({
    nodeId: productId,
    sku,
    priceDisplay,
    specifications,
  });

  const bySlug = new Map([...silkProducts, ...handloomProducts].map((n) => [n.slug, n.id]));
  const pid = (slug: string) => {
    const id = bySlug.get(slug);
    if (!id) throw new Error(`Seed product not found: ${slug}`);
    return id;
  };

  await db.insert(productProfiles).values([
    spec(pid("kashi-brocade-bridal-saree"), "BN-001", "₹48,000", {
      Fabric: "Pure Katan silk",
      Weave: "Banarasi kadhwa brocade",
      Colour: "Deep purple with gold zari",
      Border: "Broad self-colour zari border",
      Pallu: "Heavy brocade pallu with elephant and vine motifs",
      Length: "5.5 m plus 0.8 m unstitched blouse piece",
      Occasion: "Wedding, reception",
      Care: "Dry clean only; store wrapped in muslin",
      Origin: "Handwoven in Varanasi, Uttar Pradesh",
    }),
    spec(pid("banarasi-katan-silk-pallu-saree"), "BN-002", "₹34,500", {
      Fabric: "Pure Katan silk",
      Weave: "Banarasi cutwork",
      Colour: "Ruby red with gold zari",
      Border: "Jewelled zari border",
      Pallu: "Fine gold buti pallu",
      Length: "5.5 m plus 0.8 m unstitched blouse piece",
      Occasion: "Wedding, festival",
      Care: "Dry clean only",
      Origin: "Handwoven in Varanasi, Uttar Pradesh",
    }),
    spec(pid("koorai-pure-silk-saree"), "KP-001", "₹27,900", {
      Fabric: "Pure mulberry silk",
      Weave: "Korvai join, traditional Koorai check",
      Colour: "Red, blue and gold checks",
      Zari: "Tested gold zari",
      Border: "Contrast deep border",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Wedding, muhurtham",
      Care: "Dry clean only",
      Origin: "Handwoven in Kanchipuram, Tamil Nadu",
    }),
    spec(pid("kanchipuram-gold-zari-saree-cream"), "KP-002", "₹31,000", {
      Fabric: "Pure Kanchipuram silk",
      Weave: "Kanchipuram butta weave",
      Colour: "Ivory cream with gold",
      Zari: "Pure gold zari border",
      Border: "Broad woven gold border",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Engagement, temple, reception",
      Care: "Dry clean only",
      Origin: "Handwoven in Kanchipuram, Tamil Nadu",
    }),
    spec(pid("manthrakodi-heirloom-saree"), "KP-003", "₹22,500", {
      Fabric: "Pure silk with kasavu border",
      Weave: "Kerala Manthrakodi",
      Colour: "Orange and red with gold",
      Zari: "Gold zari motifs",
      Border: "Kasavu gold border",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Wedding, first-day heirloom gift",
      Care: "Dry clean only; store in muslin",
      Origin: "Woven in Kerala",
    }),
    spec(pid("chanderi-heritage-silk-saree"), "CH-001", "₹12,800", {
      Fabric: "Chanderi silk-cotton",
      Weave: "Chanderi handloom",
      Colour: "Black, ivory and red",
      Border: "Red woven border",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Festival, day event, summer",
      Care: "Dry clean or gentle hand wash",
      Origin: "Handwoven in Chanderi, Madhya Pradesh",
    }),
    spec(pid("swarnachari-green-silk-saree"), "SW-001", "₹38,000", {
      Fabric: "Pure Bengal silk",
      Weave: "Swarnachari brocade",
      Colour: "Forest green with gold",
      Brocade: "All-over gold figure and temple panel motifs",
      Border: "Woven figurative border",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Wedding, grand celebration",
      Care: "Dry clean only",
      Origin: "Handwoven in Bengal",
    }),
    spec(pid("shapla-navy-jamdani-saree"), "JM-001", "₹14,900", {
      Fabric: "Fine cotton-silk",
      Weave: "Handloom Jamdani",
      Colour: "Navy with white motifs",
      Border: "Woven striped pallu with tassels",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Evening, festival, gifting",
      Care: "Dry clean first; then gentle hand wash",
      Origin: "Handwoven in Bengal",
    }),
    spec(pid("shapla-black-jamdani-saree"), "JM-002", "₹14,900", {
      Fabric: "Fine cotton-silk",
      Weave: "Handloom Jamdani",
      Colour: "Charcoal black with pale silver",
      Border: "Broad woven border",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Evening, festival",
      Care: "Dry clean first; then gentle hand wash",
      Origin: "Handwoven in Bengal",
    }),
    spec(pid("shapla-plum-jamdani-saree"), "JM-003", "₹15,400", {
      Fabric: "Fine cotton-silk",
      Weave: "Handloom Jamdani",
      Colour: "Plum with pale gold",
      Border: "Deep wine pallu",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Dinner, festival",
      Care: "Dry clean first; then gentle hand wash",
      Origin: "Handwoven in Bengal",
    }),
    spec(pid("indigo-bandhani-saree"), "BD-001", "₹8,600", {
      Fabric: "Gossamer cotton",
      Weave: "Hand-tied Bandhani",
      Colour: "Indigo with gold dots and vermilion pallu",
      Border: "Mustard woven border",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Festival, haldi, day event",
      Care: "Hand wash separately in cold water",
      Origin: "Tied and dyed in Kutch, Gujarat",
    }),
    spec(pid("vermilion-bandhani-saree"), "BD-002", "₹9,200", {
      Fabric: "Gossamer cotton",
      Weave: "Hand-tied Bandhani",
      Colour: "Vermilion with indigo and gold bands",
      Border: "Tie-dye banded pallu",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Wedding, festival",
      Care: "Hand wash separately in cold water",
      Origin: "Tied and dyed in Kutch, Gujarat",
    }),
    spec(pid("mulmul-cotton-tie-dye-saree"), "CT-001", "₹4,800", {
      Fabric: "100% mulmul cotton",
      Weave: "Tie-dye on mulmul",
      Colour: "Sunshine yellow with red bands",
      Border: "Matching striped pallu",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Everyday, summer, haldi",
      Care: "Machine wash cold, line dry in shade",
      Origin: "Woven and dyed in India",
    }),
    spec(pid("pothys-check-handloom-cotton-saree"), "CT-002", "₹5,400", {
      Fabric: "Handloom cotton",
      Weave: "Tiled check handloom",
      Colour: "Multi-colour checks",
      Border: "Woven elephant and paisley border",
      Length: "5.5 m plus 0.8 m blouse piece",
      Occasion: "Everyday, office, festival",
      Care: "Gentle hand wash or machine wash cold",
      Origin: "Handwoven in Tamil Nadu",
    }),
  ]);

  /* ---------------------------------------------------------------------- */
  /*  Galleries: each product has its cover; a few carry alternate views     */
  /* ---------------------------------------------------------------------- */
  const gallery: Array<{ nodeId: string; keys: string[] }> = [
    { nodeId: pid("kashi-brocade-bridal-saree"), keys: ["benaras-brocade", "banarasi-pallu"] },
    { nodeId: pid("banarasi-katan-silk-pallu-saree"), keys: ["banarasi-pallu", "benaras-brocade"] },
    { nodeId: pid("koorai-pure-silk-saree"), keys: ["koorai-red", "kanchipuram-cream"] },
    { nodeId: pid("manthrakodi-heirloom-saree"), keys: ["heirloom-orange", "koorai-red"] },
    { nodeId: pid("swarnachari-green-silk-saree"), keys: ["swarnachari-green", "chanderi-display"] },
    { nodeId: pid("shapla-navy-jamdani-saree"), keys: ["shapla-navy", "shapla-black", "shapla-plum"] },
    { nodeId: pid("vermilion-bandhani-saree"), keys: ["bandhani-vermilion", "bandhani-indigo"] },
    { nodeId: pid("mulmul-cotton-tie-dye-saree"), keys: ["mulmul-cotton", "pothys-check"] },
  ];
  await db.insert(nodeMedia).values(
    gallery.flatMap(({ nodeId, keys }) => keys.map((key, index) => ({ nodeId, mediaId: img(key), position: index }))),
  );

  /* ---------------------------------------------------------------------- */
  /*  Showcase cards on the home page                                        */
  /* ---------------------------------------------------------------------- */
  await db.insert(showcaseCards).values([
    {
      title: "Banarasi, in gold",
      subtitle: "The bridal edit",
      description: "Kadhwa brocade, real zari and broad pallus from the pit looms of Varanasi.",
      mediaId: img("benaras-brocade"),
      linkType: "node",
      linkTreeId: silkTree!.id,
      linkNodeId: banarasi!.id,
      position: 0,
    },
    {
      title: "Jamdani, woven by hand",
      subtitle: "From the looms of Bengal",
      description: "A discontinuous weft, motifs woven one by one — and months in the making.",
      mediaId: img("shapla-navy"),
      linkType: "node",
      linkTreeId: handloomTree!.id,
      linkNodeId: jamdani!.id,
      position: 1,
    },
    {
      title: "Bandhani from Kutch",
      subtitle: "A thousand tiny knots",
      description: "Hand-tied dots dipped in indigo and vermilion, then loosened to reveal the pattern.",
      mediaId: img("bandhani-vermilion"),
      linkType: "node",
      linkTreeId: handloomTree!.id,
      linkNodeId: bandhani!.id,
      position: 2,
    },
    {
      title: "The Loom",
      subtitle: "Our story",
      description: "How we choose the weaves in this showcase, and the weaving clusters behind them.",
      mediaId: img("chanderi-display"),
      linkType: "url",
      linkUrl: "/#story",
      position: 3,
    },
  ]);

  /* ---------------------------------------------------------------------- */
  /*  Site settings                                                          */
  /* ---------------------------------------------------------------------- */
  await db.insert(siteSettings).values({
    id: 1,
    brandName: "Sri Gurukripa",
    tagline: "Handwoven sarees from the looms of India.",
    announcement: "The wedding edit has arrived — Banarasi, Kanchipuram and heirloom silks.",
    heroEyebrow: "The Wedding Edit",
    heroTitle: "Six yards, a hundred years of craft.",
    heroSubtitle:
      "A showcase of handwoven sarees — Banarasi, Kanchipuram, Chanderi, Jamdani and Bandhani — chosen from weavers across India.",
    heroMediaId: img("mulmul-cotton"),
    heroPrimaryLabel: "Explore Silk",
    heroPrimaryHref: "/silk",
    heroSecondaryLabel: "Our story",
    heroSecondaryHref: "/#story",
    storyEyebrow: "The Loom",
    storyTitle: "Woven slowly, worn for generations.",
    storyBody:
      "Sri Gurukripa is a saree showcase: a small, carefully chosen library of handwoven six yards from the weaving clusters of Varanasi, Kanchipuram, Chanderi, Bengal and Kutch.\n\nWe work directly with weaver families and co-operatives. Each saree arrives with its own blouse piece, a care card and the name of the tradition it comes from. We keep our collection small so every piece can be seen, touched and understood.\n\nVisit the showroom to feel the zari, see the pallus up close and find the saree that belongs to your next celebration.",
    storyMediaId: img("chanderi-display"),
    storyPoints: [
      "Pure silk and handloom cottons, sourced directly from weaving clusters",
      "Banarasi, Kanchipuram, Chanderi, Jamdani and Bandhani traditions under one roof",
      "Every saree comes with a matching unstitched blouse piece and care card",
    ],
    contactEmail: "hello@srigurukripa.example",
    contactPhone: "+91 11 4000 0000",
    address: "MG Road, Nagar",
    instagramUrl: "https://instagram.com/",
    facebookUrl: "https://facebook.com/",
    footerNote: "Showroom open Tuesday to Sunday, 11:00 – 20:00.",
    seoTitle: "Sri Gurukripa — Handwoven sarees showcase",
    seoDescription:
      "Explore Sri Gurukripa's showcase of handwoven sarees — Banarasi, Kanchipuram, Chanderi, Jamdani, Bandhani and handloom cottons from across India.",
  });

  console.log("Saree showcase content seeded.");
  console.log(
    `  Trees: 2, Products: ${silkProducts.length + handloomProducts.length}, Showcase cards: 4, Media: ${mediaIds.size}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closeDb());

import "dotenv/config";
import { hash } from "bcryptjs";
import { closeDb, query } from "../src/lib/db";
import { newId } from "../src/lib/db/id";

async function upsertPlatformAdmin(email: string, passwordHash: string, name: string) {
  await query(
    `INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "status", "collegeId")
     VALUES ($1, $2, $3, $4, 'PLATFORM_ADMIN', 'ACTIVE', NULL)
     ON CONFLICT ("email") DO UPDATE
     SET "name" = EXCLUDED."name", "passwordHash" = EXCLUDED."passwordHash",
         "role" = 'PLATFORM_ADMIN', "status" = 'ACTIVE', "collegeId" = NULL`,
    [newId(), name, email, passwordHash],
  );
}

async function ensureCategory(name: string, slug: string, collegeId: string | null) {
  const existing = await query<{ id: string }>(
    `SELECT "id" FROM "Category" WHERE "collegeId" IS NOT DISTINCT FROM $1 AND "slug" = $2`,
    [collegeId, slug],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  const inserted = await query<{ id: string }>(
    `INSERT INTO "Category" ("id", "name", "slug", "collegeId") VALUES ($1, $2, $3, $4) RETURNING "id"`,
    [newId(), name, slug, collegeId],
  );
  return inserted.rows[0].id;
}

async function upsertCollege(name: string, slug: string, city: string, status: string) {
  const result = await query<{ id: string }>(
    `INSERT INTO "College" ("id", "name", "slug", "city", "status")
     VALUES ($1, $2, $3, $4, $5::"CollegeStatus")
     ON CONFLICT ("slug") DO UPDATE
     SET "name" = EXCLUDED."name", "city" = EXCLUDED."city", "status" = EXCLUDED."status"
     RETURNING "id"`,
    [newId(), name, slug, city, status],
  );
  return result.rows[0].id;
}

async function upsertMember(input: {
  name: string;
  email: string;
  passwordHash: string;
  collegeId: string;
  departmentBatch: string | null;
}) {
  const result = await query<{ id: string }>(
    `INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "status", "collegeId", "departmentBatch")
     VALUES ($1, $2, $3, $4, 'MEMBER', 'ACTIVE', $5, $6)
     ON CONFLICT ("email") DO UPDATE
     SET "name" = EXCLUDED."name", "passwordHash" = EXCLUDED."passwordHash",
         "role" = 'MEMBER', "status" = 'ACTIVE', "collegeId" = EXCLUDED."collegeId",
         "departmentBatch" = EXCLUDED."departmentBatch"
     RETURNING "id"`,
    [newId(), input.name, input.email, input.passwordHash, input.collegeId, input.departmentBatch],
  );
  return result.rows[0].id;
}

async function upsertListing(input: {
  collegeId: string;
  sellerId: string;
  categoryId: string;
  title: string;
  description: string;
  price: number;
  condition: string;
  photos: string[];
  meetupSpot?: string | null;
}) {
  const existing = await query<{ id: string }>(
    `SELECT "id" FROM "Listing" WHERE "collegeId" = $1 AND "title" = $2`,
    [input.collegeId, input.title],
  );
  if (existing.rows[0]) {
    await query(
      `UPDATE "Listing"
       SET "title" = $2, "description" = $3, "price" = $4, "condition" = $5::"ListingCondition",
           "photos" = $6, "status" = 'AVAILABLE', "meetupSpot" = $7, "sellerId" = $8,
           "categoryId" = $9, "updatedAt" = NOW()
       WHERE "id" = $1`,
      [existing.rows[0].id, input.title, input.description, input.price, input.condition, input.photos, input.meetupSpot ?? null, input.sellerId, input.categoryId],
    );
    return;
  }
  await query(
    `INSERT INTO "Listing" ("id", "title", "description", "price", "condition", "status", "photos", "meetupSpot", "collegeId", "sellerId", "categoryId", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"ListingCondition", 'AVAILABLE', $6, $7, $8, $9, $10, NOW())`,
    [newId(), input.title, input.description, input.price, input.condition, input.photos, input.meetupSpot ?? null, input.collegeId, input.sellerId, input.categoryId],
  );
}

async function main() {
  const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.PLATFORM_ADMIN_PASSWORD;
  const name = process.env.PLATFORM_ADMIN_NAME?.trim() || "Platform Admin";
  if (!email || !password || password.length < 12) {
    throw new Error("Set PLATFORM_ADMIN_EMAIL and a PLATFORM_ADMIN_PASSWORD with at least 12 characters.");
  }
  const demoPassword = process.env.DEMO_MEMBER_PASSWORD;
  if (!demoPassword || demoPassword.length < 12) {
    throw new Error("Set DEMO_MEMBER_PASSWORD to at least 12 characters to seed demo Members.");
  }
  await upsertPlatformAdmin(email, await hash(password, 12), name);

  const demoPasswordHash = await hash(demoPassword, 12);
  const defaults = [
    { name: "Books", slug: "books" },
    { name: "Electronics", slug: "electronics" },
    { name: "Cycles", slug: "cycles" },
    { name: "Dorm & Hostel", slug: "dorm-hostel" },
  ];
  const categories = new Map<string, string>();
  for (const category of defaults) {
    categories.set(category.slug, await ensureCategory(category.name, category.slug, null));
  }

  const hetaudaCollegeId = await upsertCollege("Hetauda City College", "hetaudacitycollege", "Hetauda", "ACTIVE");
  const hetaudaCategories = new Map<string, string>();
  for (const category of [
    { name: "Mobiles", slug: "mobiles" },
    { name: "Laptop", slug: "laptop" },
    { name: "Shoes", slug: "shoes" },
    { name: "Study table", slug: "study-table" },
  ]) {
    hetaudaCategories.set(category.slug, await ensureCategory(category.name, category.slug, hetaudaCollegeId));
  }

  const hetaudaSellerId = await upsertMember({
    name: "Demo Hetauda Member",
    email: "demo-hetauda@market.demo",
    passwordHash: demoPasswordHash,
    collegeId: hetaudaCollegeId,
    departmentBatch: "Computing",
  });
  const hetaudaListings = [
    { title: "HP victus 15", description: "HP victus 15 16/512", price: 100000, condition: "LIKE_NEW", category: "laptop", photos: ["/uploads/listings/9df42d2c-ea3c-4896-9ff0-22f794e2240c.jpg", "/uploads/listings/9e789139-14a1-434e-a8de-fd2693cb4b56.jpg"], meetupSpot: "Manakamana dada" },
    { title: "iphone 17", description: "For sale is an iPhone 17 with 6 GB of RAM and 128 GB of storage. The device is in unknown condition.", price: 80000, condition: "GOOD", category: "mobiles", photos: ["/uploads/listings/11cce6d1-beff-4c65-b6a2-dd3084351fd1.jpg", "/uploads/listings/3ae243ff-fdd7-49a5-956f-0d85aed337fd.jpg"], meetupSpot: "Banasgandhi" },
    { title: "Cycle", description: "This red cycle features a gear system with a maximum of 12 gears. It is a product from the brand Everest.", price: 12000, condition: "FAIR", category: "cycles", photos: ["/uploads/listings/9f235db2-4cb6-4032-bde6-06da54e74453.jpg"], meetupSpot: "College gate" },
    { title: "Copy", description: "Copies available for sale at 50 rupees each.", price: 50, condition: "NEW", category: "books", photos: ["/uploads/listings/407f8c36-ebbd-4c69-985e-b31d0a8c7aae.jpg", "/uploads/listings/2d9aa773-2d2f-4822-b45a-9bc156cc559e.jpg", "/uploads/listings/9e15751a-b54b-4767-9243-481dfde663c1.jpg", "/uploads/listings/93e9407a-ff8b-4c3e-9a92-0d49510cc227.jpg"] },
    { title: "Shoes", description: "Doctor Martin shoes for sale. They can be worn for casual or college settings. They are a European size 40.", price: 2400, condition: "GOOD", category: "shoes", photos: ["/uploads/listings/d79334cd-926d-4013-a34f-718e03e74ef5.jpg", "/uploads/listings/1719072a-00b9-4b65-b4d8-189e01103b4a.jpg", "/uploads/listings/7218c642-3b47-4516-a040-9c2bb392f331.jpg", "/uploads/listings/83b13c5c-4193-459e-a9eb-60b09e8727a2.jpg"] },
    { title: "Study table", description: "This study table is of good quality and was recently made. Unfortunately, I no longer have space for it.", price: 4000, condition: "NEW", category: "study-table", photos: ["/uploads/listings/37be1fa5-564f-4fa0-9d5e-7c42b87b9abc.jpg", "/uploads/listings/d9ae2bd4-e68d-4580-8d95-22aefc91812e.jpg"] },
  ];
  for (const listing of hetaudaListings) {
    await upsertListing({
      title: listing.title,
      description: listing.description,
      price: listing.price,
      condition: listing.condition,
      photos: listing.photos,
      meetupSpot: listing.meetupSpot ?? null,
      collegeId: hetaudaCollegeId,
      sellerId: hetaudaSellerId,
      categoryId: hetaudaCategories.get(listing.category) ?? categories.get(listing.category)!,
    });
  }

  const demos = [
    {
      name: "Demo Kathmandu College", slug: "demo-kathmandu", city: "Kathmandu",
      email: "demo-kathmandu@market.demo", seller: "Asha Shrestha", departmentBatch: "Computing / 2026",
      listings: [
        { title: "Physics textbook, second edition", category: "books", price: 1200, condition: "GOOD", description: "A clear, well-kept textbook with only light notes in two chapters.", photo: "/images/bodo-language-textbooks.jpg" },
        { title: "City bicycle, ready to ride", category: "cycles", price: 8500, condition: "LIKE_NEW", description: "Recently serviced city bike with working lights and a lock.", photo: "/images/parked-bicycle-with-graffitied-building-facade-and.jpg" },
        { title: "Noise cancelling headphones", category: "electronics", price: 2400, condition: "FAIR", description: "Good sound and battery. Small marks on the case.", photo: "/images/bose-quietcomfort-25-acoustic-noise-cancelling-headphones.jpg" },
      ],
    },
    {
      name: "Demo Pokhara College", slug: "demo-pokhara", city: "Pokhara",
      email: "demo-pokhara@market.demo", seller: "Bikash Gurung", departmentBatch: "Business / 2025",
      listings: [
        { title: "Backpack for weekend field trips", category: "dorm-hostel", price: 3000, condition: "LIKE_NEW", description: "Lightweight hiking pack with a rain cover.", photo: "/images/plecak-hiker-50-l-himountain.jpg" },
      ],
    },
  ];
  for (const demo of demos) {
    const collegeId = await upsertCollege(demo.name, demo.slug, demo.city, "ACTIVE");
    const sellerId = await upsertMember({
      name: demo.seller,
      email: demo.email,
      passwordHash: demoPasswordHash,
      collegeId,
      departmentBatch: demo.departmentBatch,
    });
    for (const listing of demo.listings) {
      await upsertListing({
        title: listing.title,
        description: listing.description,
        price: listing.price,
        condition: listing.condition,
        photos: [listing.photo],
        collegeId,
        sellerId,
        categoryId: categories.get(listing.category)!,
      });
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => closeDb());

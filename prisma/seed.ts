import "dotenv/config";
import { hash } from "bcryptjs";
import { ListingCondition, ListingStatus, UserRole, UserStatus } from "../src/generated/prisma/client";
import { prisma } from "../src/lib/prisma";

async function main() {
  const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.PLATFORM_ADMIN_PASSWORD;
  const name = process.env.PLATFORM_ADMIN_NAME?.trim() || "Platform Admin";
  if (!email || !password || password.length < 12) {
    throw new Error("Set PLATFORM_ADMIN_EMAIL and a PLATFORM_ADMIN_PASSWORD with at least 12 characters.");
  }
  await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash: await hash(password, 12), role: UserRole.PLATFORM_ADMIN, status: UserStatus.ACTIVE, collegeId: null },
    create: { name, email, passwordHash: await hash(password, 12), role: UserRole.PLATFORM_ADMIN, status: UserStatus.ACTIVE },
  });

  const demoPassword = process.env.DEMO_MEMBER_PASSWORD;
  if (!demoPassword || demoPassword.length < 12) {
    throw new Error("Set DEMO_MEMBER_PASSWORD to at least 12 characters to seed demo Members.");
  }
  const demoPasswordHash = await hash(demoPassword, 12);
  const defaults = [
    { name: "Books", slug: "books" },
    { name: "Electronics", slug: "electronics" },
    { name: "Cycles", slug: "cycles" },
    { name: "Dorm & Hostel", slug: "dorm-hostel" },
  ];
  const categories = new Map<string, string>();
  for (const category of defaults) {
    const existing = await prisma.category.findFirst({ where: { collegeId: null, slug: category.slug } });
    const saved = existing ?? await prisma.category.create({ data: category });
    categories.set(category.slug, saved.id);
  }

  const demos = [
    {
      name: "Demo Kathmandu College", slug: "demo-kathmandu", city: "Kathmandu",
      email: "demo-kathmandu@market.demo", seller: "Asha Shrestha", departmentBatch: "Computing / 2026",
      listings: [
        { title: "Physics textbook, second edition", category: "books", price: 1200, condition: ListingCondition.GOOD, description: "A clear, well-kept textbook with only light notes in two chapters.", photo: "/images/bodo-language-textbooks.jpg" },
        { title: "City bicycle, ready to ride", category: "cycles", price: 8500, condition: ListingCondition.LIKE_NEW, description: "Recently serviced city bike with working lights and a lock.", photo: "/images/parked-bicycle-with-graffitied-building-facade-and.jpg" },
        { title: "Noise cancelling headphones", category: "electronics", price: 2400, condition: ListingCondition.FAIR, description: "Good sound and battery. Small marks on the case.", photo: "/images/bose-quietcomfort-25-acoustic-noise-cancelling-headphones.jpg" },
      ],
    },
    {
      name: "Demo Pokhara College", slug: "demo-pokhara", city: "Pokhara",
      email: "demo-pokhara@market.demo", seller: "Bikash Gurung", departmentBatch: "Business / 2025",
      listings: [
        { title: "Backpack for weekend field trips", category: "dorm-hostel", price: 3000, condition: ListingCondition.LIKE_NEW, description: "Lightweight hiking pack with a rain cover.", photo: "/images/plecak-hiker-50-l-himountain.jpg" },
      ],
    },
  ];
  for (const demo of demos) {
    const college = await prisma.college.upsert({
      where: { slug: demo.slug },
      update: { name: demo.name, city: demo.city, status: "ACTIVE" },
      create: { name: demo.name, slug: demo.slug, city: demo.city, status: "ACTIVE" },
    });
    const seller = await prisma.user.upsert({
      where: { email: demo.email },
      update: { name: demo.seller, passwordHash: demoPasswordHash, role: UserRole.MEMBER, status: UserStatus.ACTIVE, collegeId: college.id, departmentBatch: demo.departmentBatch },
      create: { name: demo.seller, email: demo.email, passwordHash: demoPasswordHash, role: UserRole.MEMBER, status: UserStatus.ACTIVE, collegeId: college.id, departmentBatch: demo.departmentBatch },
    });
    for (const listing of demo.listings) {
      const existing = await prisma.listing.findFirst({ where: { collegeId: college.id, title: listing.title } });
      const data = {
        title: listing.title, description: listing.description, price: listing.price,
        condition: listing.condition, photos: [listing.photo], status: ListingStatus.AVAILABLE,
        collegeId: college.id, sellerId: seller.id, categoryId: categories.get(listing.category)!,
      };
      if (existing) await prisma.listing.update({ where: { id: existing.id }, data });
      else await prisma.listing.create({ data });
    }
  }
}

main().finally(async () => prisma.$disconnect());

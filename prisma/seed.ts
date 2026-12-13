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
  const demoPassword = process.env.DEMO_MEMBER_PASSWORD;
  if (!demoPassword || demoPassword.length < 12) {
    throw new Error("Set DEMO_MEMBER_PASSWORD to at least 12 characters to seed demo Members.");
  }
  await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash: await hash(password, 12), role: UserRole.PLATFORM_ADMIN, status: UserStatus.ACTIVE, collegeId: null },
    create: { name, email, passwordHash: await hash(password, 12), role: UserRole.PLATFORM_ADMIN, status: UserStatus.ACTIVE },
  });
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

  const hetaudaCollege = await prisma.college.upsert({
    where: { slug: "hetaudacitycollege" },
    update: { name: "Hetauda City College", city: "Hetauda", status: "ACTIVE" },
    create: { name: "Hetauda City College", slug: "hetaudacitycollege", city: "Hetauda", status: "ACTIVE" },
  });
  const hetaudaCategories = new Map<string, string>();
  for (const category of [
    { name: "Mobiles", slug: "mobiles" },
    { name: "Laptop", slug: "laptop" },
    { name: "Shoes", slug: "shoes" },
    { name: "Study table", slug: "study-table" },
  ]) {
    const existing = await prisma.category.findFirst({ where: { collegeId: hetaudaCollege.id, slug: category.slug } });
    const saved = existing ?? await prisma.category.create({ data: { ...category, collegeId: hetaudaCollege.id } });
    hetaudaCategories.set(category.slug, saved.id);
  }

  // Public demo data copied from the local marketplace. Real account details and
  // password hashes are intentionally not part of the source-controlled seed.
  const hetaudaSeller = await prisma.user.upsert({
    where: { email: "demo-hetauda@market.demo" },
    update: { name: "Demo Hetauda Member", passwordHash: demoPasswordHash, role: UserRole.MEMBER, status: UserStatus.ACTIVE, collegeId: hetaudaCollege.id, departmentBatch: "Computing" },
    create: { name: "Demo Hetauda Member", email: "demo-hetauda@market.demo", passwordHash: demoPasswordHash, role: UserRole.MEMBER, status: UserStatus.ACTIVE, collegeId: hetaudaCollege.id, departmentBatch: "Computing" },
  });
  const hetaudaListings = [
    { title: "HP victus 15", description: "HP victus 15 16/512", price: 100000, condition: ListingCondition.LIKE_NEW, category: "laptop", photos: ["/uploads/listings/9df42d2c-ea3c-4896-9ff0-22f794e2240c.jpg", "/uploads/listings/9e789139-14a1-434e-a8de-fd2693cb4b56.jpg"], meetupSpot: "Manakamana dada" },
    { title: "iphone 17", description: "For sale is an iPhone 17 with 6 GB of RAM and 128 GB of storage. The device is in unknown condition.", price: 80000, condition: ListingCondition.GOOD, category: "mobiles", photos: ["/uploads/listings/11cce6d1-beff-4c65-b6a2-dd3084351fd1.jpg", "/uploads/listings/3ae243ff-fdd7-49a5-956f-0d85aed337fd.jpg"], meetupSpot: "Banasgandhi" },
    { title: "Cycle", description: "This red cycle features a gear system with a maximum of 12 gears. It is a product from the brand Everest.", price: 12000, condition: ListingCondition.FAIR, category: "cycles", photos: ["/uploads/listings/9f235db2-4cb6-4032-bde6-06da54e74453.jpg"], meetupSpot: "College gate" },
    { title: "Copy", description: "Copies available for sale at 50 rupees each.", price: 50, condition: ListingCondition.NEW, category: "books", photos: ["/uploads/listings/407f8c36-ebbd-4c69-985e-b31d0a8c7aae.jpg", "/uploads/listings/2d9aa773-2d2f-4822-b45a-9bc156cc559e.jpg", "/uploads/listings/9e15751a-b54b-4767-9243-481dfde663c1.jpg", "/uploads/listings/93e9407a-ff8b-4c3e-9a92-0d49510cc227.jpg"] },
    { title: "Shoes", description: "Doctor Martin shoes for sale. They can be worn for casual or college settings. They are a European size 40.", price: 2400, condition: ListingCondition.GOOD, category: "shoes", photos: ["/uploads/listings/d79334cd-926d-4013-a34f-718e03e74ef5.jpg", "/uploads/listings/1719072a-00b9-4b65-b4d8-189e01103b4a.jpg", "/uploads/listings/7218c642-3b47-4516-a040-9c2bb392f331.jpg", "/uploads/listings/83b13c5c-4193-459e-a9eb-60b09e8727a2.jpg"] },
    { title: "Study table", description: "This study table is of good quality and was recently made. Unfortunately, I no longer have space for it.", price: 4000, condition: ListingCondition.NEW, category: "study-table", photos: ["/uploads/listings/37be1fa5-564f-4fa0-9d5e-7c42b87b9abc.jpg", "/uploads/listings/d9ae2bd4-e68d-4580-8d95-22aefc91812e.jpg"] },
  ];
  for (const listing of hetaudaListings) {
    const existing = await prisma.listing.findFirst({ where: { collegeId: hetaudaCollege.id, title: listing.title } });
    const data = {
      title: listing.title, description: listing.description, price: listing.price,
      condition: listing.condition, photos: listing.photos, status: ListingStatus.AVAILABLE,
      meetupSpot: listing.meetupSpot ?? null, collegeId: hetaudaCollege.id, sellerId: hetaudaSeller.id,
      categoryId: hetaudaCategories.get(listing.category) ?? categories.get(listing.category)!,
    };
    if (existing) await prisma.listing.update({ where: { id: existing.id }, data });
    else await prisma.listing.create({ data });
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

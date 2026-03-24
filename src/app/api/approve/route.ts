import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return new Response("Missing id", { status: 400 });

  await prisma.article.update({
    where: { id },
    data: { status: "APPROVED" },
  });

  redirect("/");
}

import type { Metadata } from "next";
import { Reader } from "@/components/reader";

export const metadata: Metadata = { title: "Lector" };

export default async function ReadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Reader key={id} id={id} />;
}

"use client";

// Ikon lucide adalah fungsi, jadi tidak bisa dikirim dari Server Component ke IconTile. Kotak jadi ini bisa.
import { BellRing, Mic, Tag } from "lucide-react";
import { IconTile } from "@/components/ios";

export const BellTile = () => <IconTile icon={BellRing} fg="#ffffff" bg="#5b21b6" />;
export const TagTile = () => <IconTile icon={Tag} fg="#6b2c00" bg="#ffecd6" />;
export const MicTile = () => <IconTile icon={Mic} fg="#ffffff" bg="#5b21b6" />;

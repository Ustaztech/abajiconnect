export const WARDS = [
  "Abaji Central",
  "Agyana/Pandagi",
  "Alu/Mamagi",
  "Gawu",
  "Nuku",
  "Rimba/Ebagi",
  "Yaba",
  "Northeast",
  "Southeast",
] as const;

export type Ward = (typeof WARDS)[number];

export type ChatKind = "person" | "group" | "channel" | "business";
export interface Contact {
  id: string;
  name: string;
  initials: string;
  ward: Ward;
  kind: ChatKind;
  avatarUserId?: string | undefined;
  description?: string | undefined;
  email?: string | undefined;
  members?: number | undefined;
  canPost?: boolean | undefined;
  muted?: boolean | undefined;
}

export interface CatalogItem {
  id: string;
  name: string;
  price: number;
  unit: string;
  inStock: boolean;
  imagePath?: string | undefined;
  imageUrl?: string | undefined;
}

export interface Business {
  id: string;
  ownerId?: string | undefined;
  name: string;
  category: string;
  ward: Ward;
  verified: boolean;
  logoPath?: string | undefined;
  logoUrl?: string | undefined;
  hours: string;
  about: string;
  contactPhone?: string | undefined;
  contactId: string;
  items: CatalogItem[];
}

export interface Artisan {
  id: string;
  userId?: string | undefined;
  name: string;
  trade: string;
  ward: Ward;
  email: string;
  phone: string;
  about: string;
  verified?: boolean | undefined;
}

export interface StatusUpdate {
  id: string;
  authorId?: string | undefined;
  author: string;
  initials: string;
  text: string;
  postedAt: number;
  expiresAt?: number | undefined;
  mediaPath?: string | undefined;
  mediaType?: "image/jpeg" | "video/mp4" | "audio/webm" | "audio/ogg" | "audio/mp4" | undefined;
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  note: string;
}

export const EMERGENCY = [
  {
    id: "emergency-nigeria-112",
    name: "Nigeria Emergency Number",
    phone: "112",
    note: "Police, fire and medical emergencies",
  },
];

export const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

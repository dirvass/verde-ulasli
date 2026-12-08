/** Admin view of one stored record: a legacy reservation enquiry or a pre-opening priority-list lead. */
export type AdminEnquiry = {
  reference: string;
  kind?: "lead";
  name: string;
  email: string;
  phone: string;
  note: string;
  createdAt: string;
  guests: string | number;
  // legacy reservation enquiries
  villa?: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  // priority-list leads
  season?: string;
  locale?: string;
};

export type Row = { label: string; value: string; href?: string };

export function enquiryRows(e: AdminEnquiry): Row[] {
  const name: Row = { label: "Name", value: e.name };
  const email: Row = { label: "Email", value: e.email, href: `mailto:${e.email}` };
  const phone: Row = { label: "Phone", value: e.phone, href: `tel:${e.phone}` };

  if (e.kind === "lead") {
    return [
      { label: "Season", value: e.season ?? "" },
      { label: "Guests", value: String(e.guests) },
      name,
      email,
      ...(e.phone ? [phone] : []),
      { label: "Language", value: e.locale ?? "" },
    ];
  }

  return [
    { label: "Villa", value: e.villa ?? "" },
    { label: "Dates", value: `${e.checkIn} → ${e.checkOut} (${e.nights}n)` },
    name,
    email,
    phone,
    { label: "Guests", value: String(e.guests) },
  ];
}

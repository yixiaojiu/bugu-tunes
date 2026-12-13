import type { Metadata } from "next";
import { AdminConsole } from "@/features/admin/admin-console";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminPage() {
  return <AdminConsole />;
}

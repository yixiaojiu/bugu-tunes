import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { Support } from "./support";
import supporters from "./supporters.json";

export const metadata: Metadata = {
  description: `通过爱发电支持${SITE_NAME}的开发和日常维护。感谢每一位支持者！`,
  alternates: { canonical: "/support" },
};

export default function SupportPage() {
  return <Support supporters={supporters} />;
}

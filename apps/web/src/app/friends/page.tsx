import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { FriendList } from "./friend-list";
import friends from "./friends.json";

const title = `友情链接 · ${SITE_NAME}`;
const description = "逛逛《星布谷地》玩家们的小站，或向布谷小调申请友链。";

export const metadata: Metadata = {
  description,
  alternates: { canonical: "/friends" },
  openGraph: { title, description, url: "/friends" },
  twitter: { card: "summary", title, description },
};

export default function FriendsPage() {
  return <FriendList friends={friends} />;
}

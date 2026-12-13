import { InstallButton } from "@/features/install/install-button";
import { HomeHeader } from "@/features/library/home-header";
import { songSummary } from "@/features/library/saved-songs";
import { SongLibrary } from "@/features/library/song-library";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { songList } from "@/songs/song-list";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: SITE_NAME,
      url: SITE_URL,
      inLanguage: "zh-CN",
      description: SITE_DESCRIPTION,
    },
    {
      "@type": "WebApplication",
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: "MusicApplication",
      operatingSystem: "Any",
      inLanguage: "zh-CN",
      isAccessibleForFree: true,
      description: SITE_DESCRIPTION,
      about: {
        "@type": "VideoGame",
        name: "星布谷地",
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "CNY",
      },
    },
  ],
};

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-4">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: 静态受控 JSON-LD 结构化数据，不含外部用户输入
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      <HomeHeader />
      <SongLibrary staticSongs={songList.map(songSummary)} />
      <div className="mt-6 text-center">
        <InstallButton />
      </div>
    </main>
  );
}

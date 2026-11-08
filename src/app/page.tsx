import { Nav } from "@/components/home/Nav";
import { AlpineExperience } from "@/components/alpine/AlpineExperience";
import { AlpineContent } from "@/components/alpine/AlpineContent";
import { JsonLd } from "@/components/JsonLd";
import { SITE } from "@/data/site";

export default function Home() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Person",
              name: SITE.name,
              url: SITE.url,
              jobTitle: SITE.role,
              sameAs: [SITE.github, SITE.linkedin, SITE.producthunt],
            },
            {
              "@type": "WebSite",
              name: SITE.name,
              url: SITE.url,
            },
          ],
        }}
      />
      <Nav variant="alpine" />
      <main id="main-content">
        <AlpineExperience><AlpineContent /></AlpineExperience>
      </main>
    </>
  );
}

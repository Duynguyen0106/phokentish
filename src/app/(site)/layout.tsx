import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Header />
      <main className="relative z-10 flex-1 pt-[var(--site-header-height)]">
        {children}
      </main>
      <Footer />
    </>
  );
}

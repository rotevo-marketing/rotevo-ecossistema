import type { Metadata } from "next";
import { Lora, Inter, Poppins, Figtree } from "next/font/google";
import "./globals.css";
import "./product-theme.css";
import "./rotevo-ui2-shared.css";
import "./rotevo-ui3.css";
import "./rotevo-design-system.css";
import "./rotevo-operational-workspace.css";

const lora = Lora({
  variable: "--font-heading",
  subsets: ["latin"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
});

const poppins = Poppins({ variable: "--font-operational-heading", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap", preload: false });
const figtree = Figtree({ variable: "--font-operational-body", subsets: ["latin"], display: "swap", preload: false });

export const metadata: Metadata = {
  title: "Rotevo | Ecossistema de Crescimento",
  description: "Planejamento estratégico, inteligência de marketing e gestão do crescimento empresarial em um único ecossistema.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${lora.variable} ${inter.variable} ${poppins.variable} ${figtree.variable} h-full antialiased`}
    >
      <body className="rv-product min-h-full flex flex-col">{children}</body>
    </html>
  );
}

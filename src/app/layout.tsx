import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import "./product-theme.css";
import "./rotevo-ui2-shared.css";
import "./rotevo-ui3.css";
import "./rotevo-design-system.css";
import "./rotevo-operational-workspace.css";
import "./rotevo-refinement.css";

const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], display: "swap" });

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
      className={`${poppins.variable} h-full antialiased`}
    >
      <body className="rv-product min-h-full flex flex-col">{children}</body>
    </html>
  );
}

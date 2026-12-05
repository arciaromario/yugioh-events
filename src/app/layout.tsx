import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Inter, Space_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { cookies } from "next/headers";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"], weight: ["500", "700"] });
// Solo para el logotipo (public/brand).
const chakra = Chakra_Petch({ variable: "--font-chakra", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: "Yugioh Events",
  description: "Torneos, ranking Elo e historial entre amigos",
  appleWebApp: { capable: true, title: "Yugioh Events", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" }],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#5b34e6",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Tema elegido en Perfil → Opciones; sin elegir, el del sistema.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="es" data-theme={theme === "system" ? undefined : theme}>
      <body className={`${inter.variable} ${grotesk.variable} ${chakra.variable} font-sans antialiased`}>
        {children}
        <RegisterServiceWorker />
        <Analytics />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={
  title:"Honfleur · Patrimoine 360°",
  description:"Espace privé de simulation patrimoniale.",
  robots:{index:false,follow:false,nocache:true},
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="fr"><body>{children}</body></html>;
}

import type { ReactNode } from "react";
import localFont from "next/font/local";
import ChatWidget from "@/components/chat/ChatWidget";

import "./globals.css";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

import { Providers } from "@/components/providers/Providers";

export const metadata = {
	title: "The Moriah Project",
  	description: "A quiet space to honor loved ones who have passed from suicide",
};

const inter = localFont({
    src: "./fonts/Inter-Variable.ttf",
    variable: "--font-sans",
    weight: "100 900",
    style: "normal",
    display: "swap",
    adjustFontFallback: "Arial",
});

const cormorant = localFont({
    src: "./fonts/CormorantGaramond-Variable.ttf",
    variable: "--font-display",
    weight: "400 600",
    style: "normal",
    display: "swap",
    adjustFontFallback: "Times New Roman",
});

export default function RootLayout({
  	children,
}: Readonly<{ children: ReactNode }>) {
	return (
		<html lang="en">
		<body 
			className={`
				${inter.variable}
				${cormorant.variable}
				bg-background
				text-foreground
				antialiased
			`}  
		>
			<Providers>
				<div className="min-h-screen">
					<SiteHeader />

					<main>
						{children}
					</main>
				</div>				
			</Providers>

			<ChatWidget/>
			<SiteFooter/>
		</body>
		</html>
	);
}
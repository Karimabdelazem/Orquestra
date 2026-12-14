import type {Metadata} from 'next';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './globals.css';
import './motion-experience.css';
import {LocaleProvider} from '@/lib/locale';
import {SkipLink} from '@/components/language-switch';
import {DemoProvider} from '@/lib/store';
export const metadata:Metadata={title:{default:'Orquestra — Everything in Sync.',template:'%s | Orquestra'},description:'A unified event operations platform for conferences, exhibitions and competitions.',robots:{index:true,follow:true}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><LocaleProvider><SkipLink/><DemoProvider>{children}</DemoProvider></LocaleProvider></body></html>}

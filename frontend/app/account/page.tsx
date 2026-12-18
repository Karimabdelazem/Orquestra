import type {Metadata} from "next";
import {IdentityWorkspace} from "@/components/identity-workspace";
export const metadata:Metadata={title:"My account",robots:{index:false,follow:false}};
export default function AccountPage(){return <IdentityWorkspace/>;}

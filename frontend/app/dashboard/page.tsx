import type { Metadata } from "next";
import { RoleDashboard } from "@/components/role-dashboard";
export const metadata:Metadata={title:"Dashboard | Orquestra",robots:{index:false,follow:false}};
export default function DashboardPage(){return <RoleDashboard/>;}

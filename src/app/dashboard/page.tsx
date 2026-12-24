import { redirect } from "next/navigation";
import { getCurrentProfile, getSession } from "@/lib/auth/server";
import DashboardView from "@/components/dashboard/DashboardView";

export default async function DashboardPage() {
    const session = await getSession();
    if (!session) {
        redirect("/login");
    }

    const profile = await getCurrentProfile();
    if (!profile) {
        redirect("/login");
    }

    return <DashboardView profile={profile} />;
}

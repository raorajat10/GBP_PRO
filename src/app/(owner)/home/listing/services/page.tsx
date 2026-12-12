import type { Metadata } from "next";
import { Suspense } from "react";
import { getOwnerContext } from "@/lib/owner/context";
import { ListSkeleton } from "@/components/skeleton";
import { ChangeRequestList } from "@/components/owner/change-request-list";
import { NoBusiness, NoProfile, PageHeader, Panel } from "@/components/owner/ui";
import { ServicesEditForm } from "@/components/services-edit-form";
import { editOwnServicesAction } from "./actions";

export const metadata: Metadata = { title: "Services" };

export default function ServicesPage() {
  return (
    <>
      <PageHeader
        title="Services"
        description="The services listed on your Google profile. Customers search for these, so list everything you offer."
      />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Services />
      </Suspense>
    </>
  );
}

async function Services() {
  const { business, snapshot } = await getOwnerContext();
  if (!business) return <NoBusiness />;
  if (!snapshot) return <NoProfile what="Your services" />;
  const services = snapshot.profile.services;

  return (
    <>
      <Panel
        title={
          services.length === 1 ? "1 service on Google" : `${services.length} services on Google`
        }
        description={
          services.length
            ? "Change the list and save. It goes straight to your Google profile."
            : "No services on Google yet. Profiles that list their services show up in more searches."
        }
      >
        <ServicesEditForm action={editOwnServicesAction} services={services} />
      </Panel>
      <ChangeRequestList clientId={business.id} areas={["services"]} />
    </>
  );
}

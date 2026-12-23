import { PageHeader } from "@/components/admin/ui";
import { CardForm } from "@/components/admin/card-form";
import { getMediaOptions, getNodeLinkOptions, getTreeOptions } from "@/app/admin/(protected)/admin-data";

export const metadata = { title: "New card" };
export const dynamic = "force-dynamic";

export default async function NewCardPage() {
  const [mediaOptions, treeOptions, nodeOptions] = await Promise.all([getMediaOptions(), getTreeOptions(), getNodeLinkOptions()]);

  return (
    <div>
      <PageHeader title="New card" description="A showcase card on the home page pairs an image with a short headline and links somewhere useful." />
      <CardForm
        mode="create"
        mediaOptions={mediaOptions}
        treeOptions={treeOptions}
        nodeOptions={nodeOptions}
        initial={{
          title: "",
          subtitle: "",
          description: "",
          mediaId: null,
          linkType: "tree",
          linkUrl: "",
          linkTreeId: null,
          linkNodeId: null,
          isPublished: true,
        }}
      />
    </div>
  );
}

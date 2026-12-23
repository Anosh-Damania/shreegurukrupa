"use client";

import { useActionState, useState } from "react";
import { saveSettingsAction } from "@/app/admin/actions";
import { AdminForm, Alert, Field, Panel, SubmitButton, TextArea, TextInput } from "@/components/admin/ui";
import { MediaPicker } from "@/components/admin/media-picker";
import type { MediaOption } from "@/lib/domain/media-option";
import type { ActionResult } from "@/lib/actions";

export interface SettingsFormValues {
  brandName: string;
  tagline: string;
  announcement: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroMediaId: string | null;
  heroPrimaryLabel: string;
  heroPrimaryHref: string;
  heroSecondaryLabel: string;
  heroSecondaryHref: string;
  storyEyebrow: string;
  storyTitle: string;
  storyBody: string;
  storyMediaId: string | null;
  storyPoints: string[];
  contactEmail: string;
  contactPhone: string;
  address: string;
  instagramUrl: string;
  facebookUrl: string;
  footerNote: string;
  seoTitle: string;
  seoDescription: string;
}

export function SettingsForm({ values, mediaOptions }: { values: SettingsFormValues; mediaOptions: MediaOption[] }) {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(saveSettingsAction, null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const [heroMediaId, setHeroMediaId] = useState<string | null>(values.heroMediaId);
  const [storyMediaId, setStoryMediaId] = useState<string | null>(values.storyMediaId);

  return (
    <AdminForm action={formAction} state={state} restoreWhen={(s) => Boolean(s && !(s as { ok: boolean }).ok)} className="space-y-6">
      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      {state?.ok ? <Alert tone="success">Settings saved. The public website has been updated.</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel title="Brand" description="Name and small texts around the site.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Brand name" htmlFor="s-brand" required error={fieldErrors?.brandName}>
                <TextInput id="s-brand" name="brandName" defaultValue={values.brandName} required maxLength={60} />
              </Field>
              <Field label="Tagline" htmlFor="s-tagline" hint="Used in metadata and footer" error={fieldErrors?.tagline}>
                <TextInput id="s-tagline" name="tagline" defaultValue={values.tagline} maxLength={160} />
              </Field>
              <Field label="Announcement bar" htmlFor="s-announcement" hint="Shown at the very top; leave empty to hide" error={fieldErrors?.announcement} className="sm:col-span-2">
                <TextInput id="s-announcement" name="announcement" defaultValue={values.announcement} maxLength={200} />
              </Field>
              <Field label="Footer note" htmlFor="s-footer-note" hint="Small line in the footer" error={fieldErrors?.footerNote} className="sm:col-span-2">
                <TextInput id="s-footer-note" name="footerNote" defaultValue={values.footerNote} maxLength={400} />
              </Field>
            </div>
          </Panel>

          <Panel title="Home page hero" description="The first thing visitors see.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Eyebrow" htmlFor="s-hero-eyebrow" hint="Small line above the title" error={fieldErrors?.heroEyebrow} className="sm:col-span-2">
                <TextInput id="s-hero-eyebrow" name="heroEyebrow" defaultValue={values.heroEyebrow} maxLength={80} placeholder="The Wedding Edit" />
              </Field>
              <Field label="Headline" htmlFor="s-hero-title" required error={fieldErrors?.heroTitle} className="sm:col-span-2">
                <TextInput id="s-hero-title" name="heroTitle" defaultValue={values.heroTitle} required maxLength={120} />
              </Field>
              <Field label="Subheading" htmlFor="s-hero-subtitle" error={fieldErrors?.heroSubtitle} className="sm:col-span-2">
                <TextArea id="s-hero-subtitle" name="heroSubtitle" rows={3} defaultValue={values.heroSubtitle} maxLength={400} />
              </Field>
              <Field label="Primary button label" htmlFor="s-hero-primary-label" error={fieldErrors?.heroPrimaryLabel}>
                <TextInput id="s-hero-primary-label" name="heroPrimaryLabel" defaultValue={values.heroPrimaryLabel} maxLength={40} placeholder="Explore Silk" />
              </Field>
              <Field label="Primary button link" htmlFor="s-hero-primary-href" error={fieldErrors?.heroPrimaryHref}>
                <TextInput id="s-hero-primary-href" name="heroPrimaryHref" defaultValue={values.heroPrimaryHref} maxLength={500} placeholder="/silk" />
              </Field>
              <Field label="Secondary button label" htmlFor="s-hero-secondary-label" error={fieldErrors?.heroSecondaryLabel}>
                <TextInput id="s-hero-secondary-label" name="heroSecondaryLabel" defaultValue={values.heroSecondaryLabel} maxLength={40} placeholder="Our story" />
              </Field>
              <Field label="Secondary button link" htmlFor="s-hero-secondary-href" error={fieldErrors?.heroSecondaryHref}>
                <TextInput id="s-hero-secondary-href" name="heroSecondaryHref" defaultValue={values.heroSecondaryHref} maxLength={500} placeholder="#story" />
              </Field>
            </div>
          </Panel>

          <Panel title="Story section" description="Editorial section further down the home page.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Eyebrow" htmlFor="s-story-eyebrow" error={fieldErrors?.storyEyebrow}>
                <TextInput id="s-story-eyebrow" name="storyEyebrow" defaultValue={values.storyEyebrow} maxLength={80} />
              </Field>
              <Field label="Title" htmlFor="s-story-title" error={fieldErrors?.storyTitle}>
                <TextInput id="s-story-title" name="storyTitle" defaultValue={values.storyTitle} maxLength={160} />
              </Field>
              <Field label="Body text" htmlFor="s-story-body" hint="Separate paragraphs with a blank line" error={fieldErrors?.storyBody} className="sm:col-span-2">
                <TextArea id="s-story-body" name="storyBody" rows={5} defaultValue={values.storyBody} maxLength={4000} />
              </Field>
              <Field label="Highlight points" htmlFor="s-story-points" hint="One per line, up to eight" error={fieldErrors?.storyPoints} className="sm:col-span-2">
                <TextArea id="s-story-points" name="storyPoints" rows={4} defaultValue={values.storyPoints.join("\n")} placeholder={"Pure silk and handloom cotton\nWoven by weaver co-operatives\nMatching blouse piece included"} />
              </Field>
            </div>
          </Panel>

          <Panel title="Contact & social">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Contact email" htmlFor="s-email" error={fieldErrors?.contactEmail}>
                <TextInput id="s-email" name="contactEmail" type="email" defaultValue={values.contactEmail} maxLength={254} />
              </Field>
              <Field label="Phone" htmlFor="s-phone" error={fieldErrors?.contactPhone}>
                <TextInput id="s-phone" name="contactPhone" defaultValue={values.contactPhone} maxLength={60} />
              </Field>
              <Field label="Address" htmlFor="s-address" error={fieldErrors?.address} className="sm:col-span-2">
                <TextArea id="s-address" name="address" rows={2} defaultValue={values.address} maxLength={400} />
              </Field>
              <Field label="Instagram URL" htmlFor="s-instagram" error={fieldErrors?.instagramUrl}>
                <TextInput id="s-instagram" name="instagramUrl" defaultValue={values.instagramUrl} maxLength={500} placeholder="https://instagram.com/…" />
              </Field>
              <Field label="Facebook URL" htmlFor="s-facebook" error={fieldErrors?.facebookUrl}>
                <TextInput id="s-facebook" name="facebookUrl" defaultValue={values.facebookUrl} maxLength={500} placeholder="https://facebook.com/…" />
              </Field>
            </div>
          </Panel>

          <Panel title="Search & social previews" description="Used for the browser tab and when the site is shared.">
            <div className="grid gap-4">
              <Field label="Meta title" htmlFor="s-seo-title" hint={`${values.seoTitle.length}/70 suggested`} error={fieldErrors?.seoTitle}>
                <TextInput id="s-seo-title" name="seoTitle" defaultValue={values.seoTitle} maxLength={70} />
              </Field>
              <Field label="Meta description" htmlFor="s-seo-description" hint="Up to 180 characters" error={fieldErrors?.seoDescription}>
                <TextArea id="s-seo-description" name="seoDescription" rows={2} defaultValue={values.seoDescription} maxLength={180} />
              </Field>
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <div className="lg:sticky lg:top-6 lg:space-y-6">
            <Panel title="Save">
              <p className="text-xs leading-relaxed text-ink-muted">Changes apply to every page of the public website immediately after saving.</p>
              <div className="mt-4">
                <SubmitButton className="w-full">Save settings</SubmitButton>
              </div>
            </Panel>
            <Panel title="Hero image">
              <MediaPicker
                name="heroMediaId"
                value={heroMediaId}
                onChange={setHeroMediaId}
                options={mediaOptions}
                label="Large background image"
                emptyLabel="No hero image"
                aspect="aspect-[4/5]"
              />
            </Panel>
            <Panel title="Story image">
              <MediaPicker
                name="storyMediaId"
                value={storyMediaId}
                onChange={setStoryMediaId}
                options={mediaOptions}
                label="Shown beside the story text"
                emptyLabel="No story image"
                aspect="aspect-[4/5]"
              />
            </Panel>
          </div>
        </div>
      </div>
    </AdminForm>
  );
}

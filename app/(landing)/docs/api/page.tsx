import type { Metadata } from 'next';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import { getLp, getT } from '@/lib/i18n/server';
import { DETAIL_FIELDS, IN_UNIT } from '@/lib/details';
import { API_BATCH_MAX, API_KEYS_MAX, API_RATE_PER_MIN } from '@/lib/publicApi';
import { breadcrumbLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';

const PATH = '/docs/api';
/** Адреса для інтеграторів — завжди з www: голий домен перенаправляє, а клієнти при цьому гублять ключ */
const BASE = 'https://www.hogarli.com/api/v1';
/** Куди веде «Create an API key»: кабінет, вкладка Import & export → API */
const CREATE = '/agent?tab=import&source=api';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized(PATH, {
    title: `${t('Hogarli API for PMS and CRM')} | ${SITE_NAME}`,
    description: t('Publish listings, prices and availability to Hogarli from your own system, for one realtor or a whole agency team, and get enquiries back by webhook.'),
  });
}

const NAV: [string, string][] = [
  ['start', 'Quick start'],
  ['auth', 'Authentication'],
  ['keys', 'Personal and team keys'],
  ['fields', 'Listing fields'],
  ['details', 'Property details'],
  ['endpoints', 'Endpoints'],
  ['status', 'Status and publishing'],
  ['webhooks', 'Enquiries webhook'],
  ['errors', 'Errors and limits'],
];

/** Поля оголошення: назва, тип, пояснення (ключ перекладу) */
const FIELDS: [string, string, string][] = [
  ['externalId', 'string', 'Required. Your code for the property, up to 120 characters. Hogarli matches on it, so sending a listing twice never makes a duplicate.'],
  ['title', 'string', 'Up to 140 characters.'],
  ['deal', 'sale | rent', 'Rent is priced per month.'],
  ['type', 'condo | house | land | commercial', 'Common words like apartment, villa or lot are understood too.'],
  ['price', 'number', 'USD. Sale price, or rent per month.'],
  ['rentTerm · minMonths · maxMonths', 'long | mid · integer · integer', 'Rentals only. mid is a mid-term rental by the month: from minMonths to maxMonths (1–12, default 1–3). long or left out on a new listing is a regular lease.'],
  ['status', 'available | reserved | sold | rented', 'Sold and rented leave the catalogue; available brings the listing back.'],
  ['published', 'boolean', 'false hides the listing; true shows again a listing hidden by the API or a feed.'],
  ['development', 'string', 'Publish the listing as a unit of an existing project: its id, slug or exact name from GET /developments. Send "" to take it out of the project.'],
  ['building · unitNo · floor', 'string · string · integer', 'Building id or name inside the project (left out: the project’s only building), unit number and floor.'],
  ['agent', 'string', 'Team keys only: id or email of the realtor the listing belongs to. Changing it hands the listing to that realtor.'],
  ['beds · baths', 'number', 'Bedrooms and bathrooms.'],
  ['sqft · areaM2', 'number', 'Living area in square feet, or in square metres.'],
  ['lotAcres · year · hoa', 'number', 'Lot size in acres, year built, monthly HOA fees in USD.'],
  ['neighborhood · city', 'string', 'For example West Bay or French Harbour. city is used when neighborhood is missing.'],
  ['address · lat · lng', 'string · number', 'Street address and map position.'],
  ['description', 'string', 'Up to 10,000 characters.'],
  ['photos', 'string[]', 'Public https links, up to 50. The first one is the cover.'],
  ['oceanfront · tags · sourceUrl', 'boolean · string[] · string', 'Beachfront flag, up to 30 features, a link to the listing on your site.'],
  ['titled · ownerFinancing', 'boolean · boolean', 'Free & clear title (new listings default to true) and owner financing (default false).'],
  ['details', 'object', 'Property features from the listing form: condition, furniture, parking, pool, view and the rest, plus the “In the apartment” list. The values are in the table below.'],
];

const ERRORS: [string, string, string][] = [
  ['400', 'bad_request', 'The body is not the JSON we expect.'],
  ['401', 'unauthorized', 'No key, a wrong key or a revoked key.'],
  ['402', 'plan_required', 'The account’s plan does not include the API. Listings already sent stay on Hogarli; requests work again after an upgrade.'],
  ['403', 'forbidden', 'The key’s account is closed, or the person who made a team key no longer manages the team’s listings.'],
  ['404', 'not_found', 'No listing with this externalId for this key.'],
  ['413', 'too_many', 'More than 100 listings in one request.'],
  ['422', 'invalid', 'One listing (PUT or PATCH) failed validation; the message says which field.'],
  ['429', 'rate_limited', 'Too many requests. Wait for the Retry-After header, then send the rest.'],
  ['500 · 503', 'server_error · not_configured', 'Something failed on our side. Send the same request again: it is safe to repeat.'],
];

const code = {
  ping: `curl ${BASE} \\
  -H "Authorization: Bearer hog_live_…"`,
  pingRes: `{
  "ok": true,
  "account": { "id": "8f1c…", "name": "Ana López" },
  "scope": "team",
  "team": { "id": "2b7e…", "name": "Bay Islands Realty" },
  "docs": "/docs/api"
}`,
  batch: `curl -X POST ${BASE}/listings \\
  -H "Authorization: Bearer hog_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{
    "listings": [
      {
        "externalId": "WB-204",
        "title": "Two-bedroom condo steps from West Bay Beach",
        "deal": "sale",
        "type": "condo",
        "price": 289000,
        "beds": 2, "baths": 2, "areaM2": 98,
        "neighborhood": "West Bay",
        "photos": ["https://cdn.example.com/wb-204/1.jpg"],
        "agent": "maria@bayislandsrealty.com"
      }
    ]
  }'`,
  details: `curl -X PATCH ${BASE}/listings/WB-204 \\
  -H "Authorization: Bearer hog_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{
    "titled": true,
    "ownerFinancing": false,
    "details": {
      "condition": "new",
      "furnished": "furnished",
      "parking": "covered",
      "ac": "split",
      "water": "municipal_cistern",
      "power": "generator",
      "outdoor": "balcony",
      "pool": "shared",
      "view": "ocean",
      "inUnit": ["kitchen", "fridge", "washer", "wifi"],
      "floorsTotal": 6
    }
  }'`,
  batchRes: `{
  "results": [
    {
      "externalId": "WB-204",
      "action": "created",
      "id": "c41d…",
      "url": "https://www.hogarli.com/listings/c41d…",
      "status": "available",
      "published": true,
      "review": "approved",
      "agent": { "id": "5a90…", "name": "María Flores" }
    }
  ],
  "created": 1, "updated": 0, "unchanged": 0, "errors": 0
}`,
  patch: `curl -X PATCH ${BASE}/listings/WB-204 \\
  -H "Authorization: Bearer hog_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{ "status": "reserved", "price": 279000 }'`,
  agents: `curl ${BASE}/agents \\
  -H "Authorization: Bearer hog_live_…"`,
  developments: `curl ${BASE}/developments \\
  -H "Authorization: Bearer hog_live_…"`,
  developmentsRes: `{
  "items": [
    {
      "id": "e349…", "slug": "duna-tower", "name": "Duna Tower",
      "owner": { "id": "219c…", "name": "Ana López" }, "units": 50,
      "buildings": [ { "id": "bf1e…", "name": "Duna Tower", "floors": 14 } ],
      "url": "https://www.hogarli.com/developments/duna-tower"
    }
  ],
  "total": 1
}`,
  unit: `curl -X PUT ${BASE}/listings/duna-tower-908 \\
  -H "Authorization: Bearer hog_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{ "development": "duna-tower", "unitNo": "908", "floor": 9,
        "title": "Duna Tower · Unit 908 · 1 Bedroom", "deal": "sale",
        "type": "condo", "price": 245000, "beds": 1, "baths": 1 }'`,
  agentsRes: `{
  "scope": "team",
  "team": { "id": "2b7e…", "name": "Bay Islands Realty" },
  "items": [
    { "id": "8f1c…", "name": "Ana López", "email": "ana@…", "role": "owner", "listings": 41 },
    { "id": "5a90…", "name": "María Flores", "email": "maria@…", "role": "agent", "listings": 17 }
  ]
}`,
  hook: `POST https://your-system.com/hogarli/leads
Content-Type: application/json
X-Hogarli-Signature: t=1797019226,v1=5f2b9c…

{
  "type": "lead.created",
  "createdAt": "2026-12-11T20:15:27.216Z",
  "listing": { "id": "c41d…", "externalId": "WB-204" },
  "agent": { "id": "5a90…", "name": "María Flores" },
  "lead": {
    "channel": "form",
    "name": "John Smith",
    "phone": "+1 555 0100",
    "email": "john@example.com",
    "message": "Is it still available in March?",
    "visitAt": null
  }
}`,
  verify: `import { createHmac, timingSafeEqual } from 'node:crypto';

// raw: the request body exactly as received, before JSON.parse
export function fromHogarli(raw: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false; // older than 5 minutes
  const expected = createHmac('sha256', secret).update(\`\${t}.\${raw}\`).digest('hex');
  const got = Buffer.from(parts.v1 ?? '', 'hex');
  return got.length === 32 && timingSafeEqual(got, Buffer.from(expected, 'hex'));
}`,
};

function Endpoint({ method, path, children }: { method: string; path: string; children: React.ReactNode }) {
  return (
    <div className="apid-ep">
      <div className="apid-ep__head">
        <span className={`apid-method apid-method--${method.toLowerCase()}`}>{method}</span>
        <code>{path}</code>
      </div>
      <div className="apid-ep__body small">{children}</div>
    </div>
  );
}

const Code = ({ children, label }: { children: string; label?: string }) => (
  <figure className="apid-code">
    {label && <figcaption>{label}</figcaption>}
    <pre><code>{children}</code></pre>
  </figure>
);

export default async function ApiDocsPage() {
  const t = await getT();
  const lp = await getLp();
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'API & integrations', path: PATH }];

  return (
    <>
      <div className="wrap page apid">
        <JsonLd data={graph(breadcrumbLd(crumbs), {
          '@type': 'TechArticle',
          url: `${SITE_URL}${PATH}`,
          headline: `${SITE_NAME} API`,
          about: { '@id': `${SITE_URL}/#organization` },
        })} />

        <section className="hero">
          <span className="hero__eyebrow">{t('API & integrations')}</span>
          <h1>{t('Connect your PMS or CRM to Hogarli')}</h1>
          <p className="hero__sub">
            {t('Publish listings, prices and availability from your own system, for one realtor or a whole agency team. Changes show on Hogarli in seconds, and enquiries come back to you.')}
          </p>
          <div className="hero__cta">
            <Link className="btn btn--primary btn--lg" href={CREATE}>
              <span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Create an API key')}
            </Link>
            <a className="btn btn--lg hero__ghost" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">{t('OpenAPI file')}</a>
          </div>
          <p className="hero__note small">{t('Included in the Business plan (also during its free trial) and in developer plans. Listings sent through the API count towards your plan like any other.')}</p>
        </section>

        <section className="apid-cards" aria-label={t('What the API does')}>
          <div className="lp-card apid-card">
            <span className="fact__ico"><Icon name="key" size={20} /></span>
            <b>{t('Personal keys')}</b>
            <p className="small muted">{t('A realtor connects their own system. The key publishes and updates only that realtor’s listings.')}</p>
          </div>
          <div className="lp-card apid-card">
            <span className="fact__ico"><Icon name="users" size={20} /></span>
            <b>{t('Team keys')}</b>
            <p className="small muted">{t('An agency connects its CRM once. The key sees every listing of the team, publishes for any realtor in it and can hand a listing to a colleague.')}</p>
          </div>
          <div className="lp-card apid-card">
            <span className="fact__ico"><Icon name="webhook" size={20} /></span>
            <b>{t('Enquiries back to you')}</b>
            <p className="small muted">{t('Every enquiry, WhatsApp tap and viewing request on your listings is sent to your system, signed, the moment it happens.')}</p>
          </div>
        </section>

        <div className="apid-layout">
          <nav className="apid-nav small" aria-label={t('Contents')}>
            <b>{t('Contents')}</b>
            {NAV.map(([id, name]) => <a key={id} href={`#${id}`}>{t(name)}</a>)}
          </nav>

          <div className="apid-body">
            <section id="start" className="apid-sec">
              <h2>{t('Quick start')}</h2>
              <ol className="apid-steps">
                <li>
                  <b>{t('Create a key')}</b>
                  <p>{t('In your dashboard open Import & export → API and create a key. The API comes with the Business plan and developer plans. Agency owners, managers and listing editors can choose “Whole team”.')}</p>
                </li>
                <li>
                  <b>{t('Check it')}</b>
                  <Code>{code.ping}</Code>
                </li>
                <li>
                  <b>{t('Send your listings')}</b>
                  <p>{t('Up to {n} per request. Send them again whenever something changes: Hogarli matches them by externalId and applies only what changed.', { n: API_BATCH_MAX })}</p>
                </li>
              </ol>
            </section>

            <section id="auth" className="apid-sec">
              <h2>{t('Authentication')}</h2>
              <p>{t('Send the key in the Authorization header on every request. Keys start with hog_live_ and are shown once; Hogarli keeps only a fingerprint. If a key is lost or leaked, revoke it in the dashboard and create a new one.')}</p>
              <Code>{'Authorization: Bearer hog_live_…'}</Code>
              <p className="apid-note">
                <Icon name="info" size={18} />
                <span>{t('Call https://www.hogarli.com. The bare domain redirects to www, and most HTTP clients drop the Authorization header when they follow a redirect.')}</span>
              </p>
            </section>

            <section id="keys" className="apid-sec">
              <h2>{t('Personal and team keys')}</h2>
              <p>{t('Both kinds use the same endpoints. The difference is whose listings the key can see and change.')}</p>
              <div className="apid-table">
                <table className="table">
                  <thead><tr><th /><th>{t('Personal key')}</th><th>{t('Team key')}</th></tr></thead>
                  <tbody>
                    <tr><th scope="row">{t('Who can create it')}</th><td data-label={t('Personal key')}>{t('A realtor on Business or a developer plan')}</td><td data-label={t('Team key')}>{t('The team owner, a manager or a listing editor')}</td></tr>
                    <tr><th scope="row">{t('What it sees')}</th><td data-label={t('Personal key')}>{t('Listings of the person who created it')}</td><td data-label={t('Team key')}>{t('Every listing of the team')}</td></tr>
                    <tr><th scope="row">{t('New listings belong to')}</th><td data-label={t('Personal key')}>{t('The key’s owner')}</td><td data-label={t('Team key')}>{t('The realtor named in agent, or the key’s creator')}</td></tr>
                    <tr><th scope="row">{t('Moving a listing')}</th><td data-label={t('Personal key')}>{t('Not possible')}</td><td data-label={t('Team key')}>{t('Send another agent to hand it to a colleague')}</td></tr>
                    <tr><th scope="row">{t('Stops working')}</th><td data-label={t('Personal key')}>{t('When revoked or the account is closed')}</td><td data-label={t('Team key')}>{t('When revoked, or when its creator leaves the team or loses the role')}</td></tr>
                  </tbody>
                </table>
              </div>
              <p>{t('Listings count towards the plan of the team, or of the realtor if they have no team. Over the limit a listing is saved but hidden, with waitingForPlan: true, until the plan allows it. New listings of unverified realtors wait for a quick review (review: pending).')}</p>
              <p>{t('Owners, managers and listing editors see the team’s keys in the dashboard, with every request in the last 30 days, and can revoke them.')}</p>
            </section>

            <section id="fields" className="apid-sec">
              <h2>{t('Listing fields')}</h2>
              <p>{t('Every field except externalId is optional. A field you leave out is not changed, so a price update can be just { "price": 279000 }.')}</p>
              <div className="apid-table">
                <table className="table">
                  <thead><tr><th>{t('Field')}</th><th>{t('Type')}</th><th>{t('Notes')}</th></tr></thead>
                  <tbody>
                    {FIELDS.map(([f, type, note]) => (
                      <tr key={f}><td><code>{f}</code></td><td className="apid-type" data-label={t('Type')}>{type}</td><td data-label={t('Notes')}>{t(note)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="details" className="apid-sec">
              <h2>{t('Property details')}</h2>
              <p>{t('The features a realtor picks in the listing form go in the details object. Send only what you know: a field you leave out is not changed, and null clears it. The English label works as well as the value, so "Ocean view" is the same as "ocean".')}</p>
              <Code label={t('Request')}>{code.details}</Code>
              <div className="apid-table">
                <table className="table">
                  <thead><tr><th>{t('Field')}</th><th>{t('Values')}</th></tr></thead>
                  <tbody>
                    {DETAIL_FIELDS.map((f) => (
                      <tr key={f.key}>
                        <td><code>details.{f.key}</code><div className="small muted">{t(f.label)}{f.rentOnly ? ` · ${t('rentals')}` : ''}</div></td>
                        <td data-label={t('Values')}>{f.options.map(([k, label], i) => (
                          <span key={k}>{i ? ' · ' : ''}<code>{k}</code> {t(label)}</span>
                        ))}</td>
                      </tr>
                    ))}
                    <tr>
                      <td><code>details.inUnit</code><div className="small muted">{t('In the apartment')}</div></td>
                      <td data-label={t('Values')}>{t('A list; it replaces the whole list, [] clears it.')} {IN_UNIT.map(([k, label], i) => (
                        <span key={k}>{i ? ' · ' : ''}<code>{k}</code> {t(label)}</span>
                      ))}</td>
                    </tr>
                    <tr>
                      <td><code>details.floorsTotal</code><div className="small muted">{t('Floors in the building')}</div></td>
                      <td data-label={t('Values')}>{t('A whole number from 1 to 200. Shown as “3 of 8” with floor.')}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section id="endpoints" className="apid-sec">
              <h2>{t('Endpoints')}</h2>
              <p>{t('All paths start with')} <code>{BASE}</code>.</p>

              <Endpoint method="GET" path="/">
                <p>{t('Checks the key and tells whose it is.')}</p>
                <Code label={t('Response')}>{code.pingRes}</Code>
              </Endpoint>

              <Endpoint method="GET" path="/agents">
                <p>{t('People the key can publish for. A team key lists every active realtor of the team; their id or email goes into agent.')}</p>
                <Code label={t('Request')}>{code.agents}</Code>
                <Code label={t('Response')}>{code.agentsRes}</Code>
              </Endpoint>

              <Endpoint method="GET" path="/developments">
                <p>{t('Projects the key can publish units into: your own and those of teams where you manage listings (a team key: the team’s projects), with their buildings. Put the id, slug or name into development.')}</p>
                <Code label={t('Request')}>{code.developments}</Code>
                <Code label={t('Response')}>{code.developmentsRes}</Code>
                <p>{t('Units of these projects are matched by externalId even when another realtor of the team created them, so the API updates the unit that is already in the project instead of making a copy. A new unit goes to the project owner unless you name an agent; area and map position come from the project.')}</p>
                <Code label={t('Request')}>{code.unit}</Code>
              </Endpoint>

              <Endpoint method="GET" path="/listings">
                <p>{t('Listings the key can see that have an externalId. Filters: page, limit (up to 200), status, published, agent, development.')}</p>
              </Endpoint>

              <Endpoint method="POST" path="/listings">
                <p>{t('Creates or updates up to {n} listings in one request. The answer is always 200 with a result for each listing, so one bad row never blocks the rest.', { n: API_BATCH_MAX })}</p>
                <Code label={t('Request')}>{code.batch}</Code>
                <Code label={t('Response')}>{code.batchRes}</Code>
              </Endpoint>

              <Endpoint method="GET" path="/listings/{externalId}">
                <p>{t('One listing with its current status, publication and agent.')}</p>
              </Endpoint>

              <Endpoint method="PUT" path="/listings/{externalId}">
                <p>{t('Creates the listing or updates it. Answers 201 when created, 200 when updated, 422 when a field is wrong.')}</p>
              </Endpoint>

              <Endpoint method="PATCH" path="/listings/{externalId}">
                <p>{t('Changes only the fields you send. The usual call when a unit is reserved, sold, rented or repriced.')}</p>
                <Code label={t('Request')}>{code.patch}</Code>
              </Endpoint>

              <Endpoint method="DELETE" path="/listings/{externalId}">
                <p>{t('Unpublishes the listing. Nothing is deleted: views and enquiries stay, and PATCH { "published": true } brings it back.')}</p>
              </Endpoint>
            </section>

            <section id="status" className="apid-sec">
              <h2>{t('Status and publishing')}</h2>
              <ul className="apid-list">
                <li><code>available</code> — {t('on sale or for rent, shown in the catalogue.')}</li>
                <li><code>reserved</code> — {t('still shown, marked as reserved.')}</li>
                <li><code>sold</code> · <code>rented</code> — {t('leave the catalogue. Send available when the unit is back on the market.')}</li>
                <li><code>published: false</code> — {t('hides the listing without changing its status, for example while you fix the photos.')}</li>
              </ul>
              <p>{t('Each result also carries review (approved, pending or rejected) and waitingForPlan, so your system can show why a listing is not visible yet.')}</p>
            </section>

            <section id="webhooks" className="apid-sec">
              <h2>{t('Enquiries webhook')}</h2>
              <p>{t('Edit the key in the dashboard and fill in “Send enquiries to” with an https link on your side and a signing secret. Every new enquiry, WhatsApp tap and viewing request on a listing sent with this key is then POSTed there.')}</p>
              <Code label={t('What arrives')}>{code.hook}</Code>
              <p>{t('Check the signature before you trust the body: an HMAC-SHA256 of the timestamp, a dot and the raw body, with your secret.')}</p>
              <Code label="Node.js">{code.verify}</Code>
              <p>{t('Answer with any 2xx within 5 seconds. We send each enquiry once; if your server is down the enquiry still reaches the realtor in the Hogarli dashboard, so nothing is lost. channel is form, whatsapp or visit; visitAt is set for viewing requests.')}</p>
            </section>

            <section id="errors" className="apid-sec">
              <h2>{t('Errors and limits')}</h2>
              <p>{t('Errors come back as { "error": { "code": "…", "message": "…" } } with a message you can show to a person.')}</p>
              <div className="apid-table">
                <table className="table">
                  <thead><tr><th>HTTP</th><th>{t('Code')}</th><th>{t('When')}</th></tr></thead>
                  <tbody>
                    {ERRORS.map(([http, c, when]) => (
                      <tr key={http}><td><code>{http}</code></td><td data-label={t('Code')}><code>{c}</code></td><td data-label={t('When')}>{t(when)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="apid-list">
                <li>{t('Up to {n} requests a minute per key.', { n: API_RATE_PER_MIN })}</li>
                <li>{t('Up to {n} listings per request.', { n: API_BATCH_MAX })}</li>
                <li>{t('Up to {n} active keys per person. Give each system its own key.', { n: API_KEYS_MAX })}</li>
                <li>{t('Every request is safe to repeat: the same body gives the same result.')}</li>
              </ul>
            </section>
          </div>
        </div>

        <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
      </div>

      <section className="lp-cta">
        <div className="lp-wrap lp-cta__in">
          <div>
            <h2>{t('Connect your system today')}</h2>
            <p>{t('Create a key in a minute. If your PMS or CRM needs help with the connection, write to us and we will set it up together.')}</p>
          </div>
          <div className="lp-cta__btns">
            <Link className="btn btn--orange btn--lg" href={CREATE}>
              <span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Create an API key')}
            </Link>
            <Link className="btn btn--lg lp-cta__ghost" href={lp('/for-agents')}>{t('For agents')}</Link>
          </div>
        </div>
      </section>
    </>
  );
}

import { NextResponse } from 'next/server';
import { API_BATCH_MAX, API_RATE_PER_MIN } from '@/lib/publicApi';
import { DETAIL_FIELDS, IN_UNIT } from '@/lib/details';
import { SITE_URL } from '@/lib/site';

/** Характеристики (0131): ті самі ключі й значення, що у формі оголошення */
const details = {
  type: 'object',
  description: 'Property features, as in the listing form (Details → Features and “In the apartment”). Send only the fields you know; null clears one. The English label of a value is understood too (“Ocean view” = ocean). The same fields are also accepted at the top level of the listing.',
  properties: {
    ...Object.fromEntries(DETAIL_FIELDS.map((f) => [f.key, {
      type: ['string', 'null'], enum: [...f.options.map(([k]) => k), null],
      description: `${f.label}${f.rentOnly ? ' (rentals)' : ''}: ${f.options.map(([k, l]) => `${k} = ${l}`).join(', ')}`,
    }])),
    inUnit: { type: ['array', 'null'], items: { type: 'string', enum: IN_UNIT.map(([k]) => k) }, description: `In the apartment. Replaces the whole list; [] or null clears it. ${IN_UNIT.map(([k, l]) => `${k} = ${l}`).join(', ')}` },
    floorsTotal: { type: ['integer', 'null'], minimum: 1, maximum: 200, description: 'Floors in the building, for “3 of 8”.' },
  },
};

export const dynamic = 'force-static';

const listing = {
  type: 'object',
  properties: {
    externalId: { type: 'string', maxLength: 120, description: 'Your code for the property. Hogarli matches on it, so sending the same listing twice never makes a duplicate.' },
    title: { type: 'string', maxLength: 140 },
    deal: { type: 'string', enum: ['sale', 'rent'], description: 'rent is priced per month' },
    type: { type: 'string', enum: ['condo', 'house', 'land', 'commercial'], description: 'Common words like apartment, villa or lot are understood too.' },
    price: { type: 'number', description: 'USD. Sale price, or rent per month.' },
    status: { type: 'string', enum: ['available', 'reserved', 'sold', 'rented'], description: 'sold and rented leave the catalogue; available brings the listing back.' },
    published: { type: 'boolean', description: 'false hides the listing; true shows again a listing hidden by the API or a feed.' },
    beds: { type: 'integer' }, baths: { type: 'number' }, sqft: { type: 'integer' },
    areaM2: { type: 'number', description: 'Alternative to sqft.' },
    lotAcres: { type: 'number' }, year: { type: 'integer' }, hoa: { type: 'number', description: 'Monthly fees, USD' },
    neighborhood: { type: 'string', description: 'e.g. West Bay, French Harbour. city is used when this is missing.' },
    city: { type: 'string' }, address: { type: 'string', maxLength: 120 },
    lat: { type: 'number' }, lng: { type: 'number' },
    description: { type: 'string', maxLength: 10000 },
    photos: { type: 'array', items: { type: 'string', format: 'uri' }, maxItems: 50, description: 'Public https links, first one is the cover.' },
    oceanfront: { type: 'boolean' },
    titled: { type: 'boolean', description: 'Free & clear title. New listings default to true.' },
    ownerFinancing: { type: 'boolean', description: 'The owner offers financing. Default false.' },
    details,
    tags: { type: 'array', items: { type: 'string' }, maxItems: 30 },
    sourceUrl: { type: 'string', format: 'uri' },
    development: { type: 'string', description: 'Publish as a unit of an existing project (development): its id, slug or exact name from GET /developments. Also accepted: developmentId, project. Send "" to take a listing out of its project. Units of projects the key manages are matched by externalId even if another realtor of the team created them.' },
    building: { type: 'string', description: 'Building id or name inside the project. Left out: the project’s only building, if it has one.' },
    unitNo: { type: 'string', maxLength: 20, description: 'Unit number, e.g. 507. Also accepted: unit.' },
    floor: { type: 'integer' },
    rentTerm: { type: 'string', enum: ['long', 'mid'], description: 'Rentals only: long is a regular lease, mid a mid-term rental by the month.' },
    minMonths: { type: 'integer', minimum: 1, maximum: 12, description: 'Mid-term: shortest stay in months (default 1).' },
    maxMonths: { type: 'integer', minimum: 1, maximum: 12, description: 'Mid-term: longest stay in months (default 3).' },
    agent: { type: 'string', description: 'Team keys only: id or email of the realtor the listing belongs to (see GET /agents). Changing it hands the listing to that realtor. Also accepted: agentId, agentEmail.' },
  },
};

const agentRef = { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } };

const development = {
  type: 'object',
  properties: {
    id: { type: 'string' }, slug: { type: 'string' }, name: { type: 'string' }, developer: { type: 'string' },
    neighborhood: { type: 'string' }, published: { type: 'boolean' }, units: { type: 'integer' }, url: { type: 'string' },
    owner: agentRef,
    buildings: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, floors: { type: 'integer' } } } },
  },
};

const result = {
  type: 'object',
  properties: {
    externalId: { type: 'string' },
    action: { type: 'string', enum: ['created', 'updated', 'unchanged', 'error'] },
    id: { type: 'string' }, url: { type: 'string' },
    status: { type: 'string' }, published: { type: 'boolean' }, review: { type: 'string', enum: ['approved', 'pending', 'rejected'] },
    waitingForPlan: { type: 'boolean', description: 'Over the plan limit: saved but hidden until the plan allows it.' },
    changed: { type: 'array', items: { type: 'string' } },
    agent: agentRef,
    error: { type: 'string' },
  },
};

/** Опис API для інтеграторів (Postman, Zapier, генератори клієнтів) */
export function GET() {
  return NextResponse.json({
    openapi: '3.1.0',
    info: {
      title: 'Hogarli API',
      version: '1.0.0',
      description: `Push listings, prices and availability from your PMS or CRM to Hogarli. Create a key in your dashboard: Import & export → API. Up to ${API_BATCH_MAX} listings per request and ${API_RATE_PER_MIN} requests a minute per key. The API is included in the Business plan and developer plans; other plans get 402 plan_required. Fields you leave out are not changed. A personal key works with its owner’s listings; a team key works with every listing of the agency and can publish for any realtor in it. Both can publish units into the projects they manage (GET /developments, field development). Docs: https://www.hogarli.com/docs/api New listings from unverified accounts wait for moderation (review: pending).`,
    },
    // голий домен віддає 308 на www, а більшість клієнтів губить Authorization на редиректі
    servers: [{ url: `${SITE_URL.replace('://hogarli.com', '://www.hogarli.com')}/api/v1` }],
    security: [{ bearer: [] }],
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer', description: 'hog_live_… key' } },
      schemas: { Listing: listing, Result: result, Development: development },
    },
    paths: {
      '/': { get: { summary: 'Check the key', responses: { 200: { description: '{ account, scope: personal | team, team }' } } } },
      '/agents': { get: { summary: 'People you can publish for (team keys: the whole team)', responses: { 200: { description: '{ scope, team, items: { id, name, email, role, listings }[] }' } } } },
      '/developments': { get: { summary: 'Projects (developments) you can publish units into, with their buildings', responses: { 200: { description: '{ items: Development[], total }' } } } },
      '/listings': {
        get: {
          summary: 'List your listings that have an externalId',
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 200 } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'published', in: 'query', schema: { type: 'boolean' } },
            { name: 'agent', in: 'query', schema: { type: 'string' }, description: 'Team keys: only this realtor’s listings (id)' },
            { name: 'development', in: 'query', schema: { type: 'string' }, description: 'Only units of this project (id or slug)' },
          ],
          responses: { 200: { description: '{ items, page, limit, total }' } },
        },
        post: {
          summary: `Create or update up to ${API_BATCH_MAX} listings`,
          requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { listings: { type: 'array', items: { $ref: '#/components/schemas/Listing' } } } } } } },
          responses: { 200: { description: '{ results: Result[], created, updated, unchanged, errors }' } },
        },
      },
      '/listings/{externalId}': {
        parameters: [{ name: 'externalId', in: 'path', required: true, schema: { type: 'string' } }],
        get: { summary: 'One listing', responses: { 200: { description: 'Listing' }, 404: { description: 'Not found' } } },
        put: {
          summary: 'Create or update one listing',
          requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Listing' } } } },
          responses: { 200: { description: 'Updated' }, 201: { description: 'Created' }, 422: { description: 'Invalid' } },
        },
        patch: {
          summary: 'Change some fields, e.g. { "status": "rented" } or { "price": 1800 }',
          requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Listing' } } } },
          responses: { 200: { description: 'Updated' }, 422: { description: 'Invalid' } },
        },
        delete: { summary: 'Unpublish (the listing is kept, stats and enquiries stay)', responses: { 200: { description: 'Unpublished' } } },
      },
    },
  });
}

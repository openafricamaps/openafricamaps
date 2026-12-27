create extension if not exists postgis;
create extension if not exists unaccent;

create table members (
    id           uuid primary key default gen_random_uuid(),
    phone        text unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
    name         text        not null check (length(name) between 2 and 60),
    kind         text        not null default 'person' check (kind in ('person', 'agency')),
    role         text        not null default 'member' check (role in ('member', 'moderator', 'admin')),
    whatsapp     boolean     not null default false,
    is_demo      boolean     not null default false,
    suspended_at timestamptz,
    deleted_at   timestamptz,
    created_at   timestamptz not null default now()
);

-- Un seul code valable par numéro. Il n'est gardé que haché.
create table login_codes (
    phone      text primary key,
    code_hash  bytea       not null,
    tries      int         not null default 0,
    sent_at    timestamptz not null default now(),
    sent_today int         not null default 1,
    expires_at timestamptz not null
);

create table sessions (
    token_hash bytea primary key,
    member_id  uuid        not null references members on delete cascade,
    device     text        not null default '',
    created_at timestamptz not null default now(),
    used_at    timestamptz not null default now(),
    expires_at timestamptz not null
);
create index sessions_member on sessions (member_id);

-- Les quartiers d'OpenAfricaMaps où se trouve au moins une annonce.
create table localities (
    id          text primary key,
    name        text        not null,
    area        text        not null default '',
    country     text        not null,
    center      geography(Point, 4326) not null,
    boundary    geography(MultiPolygon, 4326),
    approximate boolean     not null default false,
    -- null : le contour n'a pas encore été demandé.
    asked_at    timestamptz
);

create sequence listing_numbers start 1001;

create table listings (
    id             uuid primary key default gen_random_uuid(),
    number         int         not null unique default nextval('listing_numbers'),
    owner_id       uuid        not null references members,
    status         text        not null default 'draft'
        check (status in ('draft', 'pending', 'published', 'paused', 'rejected', 'suspended', 'closed', 'expired')),
    deal           text        not null check (deal in ('rent', 'sale')),
    kind           text        not null check (kind in ('apartment', 'house', 'land', 'office', 'shop')),
    title          text        not null default '',
    description    text        not null default '',
    price          bigint check (price between 1 and 100000000000),
    previous_price bigint,
    price_changed_at timestamptz,
    -- À l'entrée dans une location, en mois de loyer.
    advance_months int check (advance_months between 0 and 24),
    deposit_months int check (deposit_months between 0 and 24),
    fee_months     int check (fee_months between 0 and 6),
    surface        int check (surface between 5 and 10000000),
    rooms          int check (rooms between 1 and 60),
    bedrooms       int check (bedrooms between 0 and 50),
    bathrooms      int check (bathrooms between 0 and 50),
    floor          int check (floor between 0 and 60),
    furnished      boolean     not null default false,
    features       text[]      not null default '{}',
    -- Déclaré par l'annonceur, jamais vérifié ici.
    papers         text check (papers in ('title_deed', 'occupancy_permit', 'allotment_letter', 'none')),
    hint           text        not null default '',
    -- `spot` est la vraie position. `shown` est la seule qui sort du serveur et que la recherche regarde :
    -- déplacée quand l'annonceur ne veut pas montrer sa porte.
    spot           geography(Point, 4326),
    shown          geography(Point, 4326),
    exact          boolean     not null default false,
    locality_id    text references localities,
    landmark       text        not null default '',
    plus_code      text        not null default '',
    show_phone     boolean     not null default true,
    review_note    text        not null default '',
    views          int         not null default 0,
    calls          int         not null default 0,
    is_demo        boolean     not null default false,
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now(),
    submitted_at   timestamptz,
    published_at   timestamptz,
    expires_at     timestamptz,
    check (status <> 'published' or (price is not null and shown is not null and published_at is not null and expires_at is not null))
);
create index listings_owner on listings (owner_id);
create index listings_recent on listings (deal, published_at desc, id desc) where status = 'published';
create index listings_price on listings (deal, price, id) where status = 'published';
create index listings_shown on listings using gist (shown) where status = 'published';
create index listings_spot on listings using gist (spot);
create index listings_locality on listings (locality_id) where status = 'published';
create index listings_queue on listings (submitted_at) where status = 'pending';

create table photos (
    id         uuid primary key default gen_random_uuid(),
    listing_id uuid        not null references listings on delete cascade,
    -- Nom du fichier, au hasard : l'adresse d'une photo ne se devine pas.
    key        text        not null unique,
    width      int         not null,
    height     int         not null,
    position   int         not null,
    created_at timestamptz not null default now()
);
create index photos_listing on photos (listing_id, position);

create table favorites (
    member_id  uuid        not null references members on delete cascade,
    listing_id uuid        not null references listings on delete cascade,
    created_at timestamptz not null default now(),
    primary key (member_id, listing_id)
);
create index favorites_listing on favorites (listing_id);

-- Une surface où chercher : un temps de trajet, ou un contour dessiné au doigt.
create table zones (
    id         text primary key,
    kind       text        not null check (kind in ('travel', 'drawn')),
    label      text        not null,
    area       geography(Geometry, 4326) not null,
    created_at timestamptz not null default now()
);
create index zones_age on zones (created_at);

-- Ce qu'OpenAfricaMaps sait autour d'un point, gardé trente jours.
create table surroundings (
    cell     text primary key,
    found    jsonb       not null,
    asked_at timestamptz not null default now()
);

create table conversations (
    id          uuid primary key default gen_random_uuid(),
    listing_id  uuid        not null references listings on delete cascade,
    seeker_id   uuid        not null references members on delete cascade,
    seeker_read timestamptz not null default now(),
    owner_read  timestamptz not null default '-infinity',
    blocked_by  uuid references members on delete set null,
    created_at  timestamptz not null default now(),
    moved_at    timestamptz not null default now(),
    unique (listing_id, seeker_id)
);
create index conversations_seeker on conversations (seeker_id, moved_at desc);

create table messages (
    id              bigint generated always as identity primary key,
    conversation_id uuid        not null references conversations on delete cascade,
    author_id       uuid        not null references members on delete cascade,
    text            text        not null check (length(text) between 1 and 2000),
    -- Une demande de visite : le jour et l'heure proposés, puis la réponse.
    visit_at        timestamptz,
    visit_answer    text check (visit_answer in ('accepted', 'declined')),
    created_at      timestamptz not null default now()
);
create index messages_conversation on messages (conversation_id, id);

create table reports (
    id          uuid primary key default gen_random_uuid(),
    listing_id  uuid        not null references listings on delete cascade,
    member_id   uuid        not null references members on delete cascade,
    reason      text        not null check (reason in ('scam', 'taken', 'wrong_price', 'wrong_place', 'stolen_photos', 'other')),
    details     text        not null default '',
    created_at  timestamptz not null default now(),
    closed_at   timestamptz,
    closed_by   uuid references members on delete set null,
    outcome     text check (outcome in ('kept', 'suspended')),
    unique (listing_id, member_id)
);
create index reports_open on reports (created_at) where closed_at is null;

create table journal (
    id         bigint generated always as identity primary key,
    actor_id   uuid references members on delete set null,
    action     text        not null,
    listing_id uuid references listings on delete set null,
    member_id  uuid references members on delete set null,
    note       text        not null default '',
    created_at timestamptz not null default now()
);
create index journal_recent on journal (id desc);

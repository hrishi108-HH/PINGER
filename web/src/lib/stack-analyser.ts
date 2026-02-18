/**
 * Stack Analyser Bridge — wraps @specfy/stack-analyser
 * to detect 700+ technologies from a cloned repository.
 *
 * Clones the repo to a temp directory, runs the analyser,
 * transforms the output, and cleans up.
 */

import { mkdtempSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

// ── Types ─────────────────────────────────────────────

export interface TechItem {
    key: string;          // e.g. "react", "postgresql", "docker"
    name: string;         // Display name
    type: string;         // TechType: "framework", "db", "cloud", etc.
    version?: string;     // Version if detected from deps
    source?: string;      // Source file where detected
}

export interface DepItem {
    ecosystem: string;    // "npm", "pip", "docker", "terraform", etc.
    name: string;         // Package name
    version: string;      // Version string
}

export interface ComponentItem {
    id: string;
    name: string;
    path: string[];
    tech: string | null;
    techs: string[];
    languages: Record<string, number>;
    dependencies: DepItem[];
    licenses: string[];
}

export interface StackAnalysisResult {
    techs: TechItem[];
    dependencies: DepItem[];
    languages: Record<string, number>;
    licenses: string[];
    components: ComponentItem[];
    raw_component_count: number;
}

// ── Tech name prettifier ──────────────────────────────

const TECH_NAMES: Record<string, string> = {
    nodejs: "Node.js", typescript: "TypeScript", javascript: "JavaScript",
    react: "React", nextjs: "Next.js", nuxtjs: "Nuxt.js",
    angular: "Angular", vuejs: "Vue.js", svelte: "Svelte",
    express: "Express", fastify: "Fastify", honojs: "Hono",
    nestjs: "NestJS", django: "Django", flask: "Flask",
    fastapi: "FastAPI", ruby: "Ruby", rails: "Rails",
    golang: "Go", rust: "Rust", python: "Python",
    java: "Java", kotlin: "Kotlin", swift: "Swift",
    csharp: "C#", cplusplus: "C++", c: "C",
    php: "PHP", perl: "Perl", lua: "Lua",
    dart: "Dart", elixir: "Elixir", haskell: "Haskell",
    postgresql: "PostgreSQL", mysql: "MySQL", mongodb: "MongoDB",
    redis: "Redis", elasticsearch: "Elasticsearch", sqlite: "SQLite",
    mariadb: "MariaDB", mssql: "SQL Server", neo4j: "Neo4j",
    clickhouse: "ClickHouse", duckdb: "DuckDB", influxdb: "InfluxDB",
    docker: "Docker", kubernetes: "Kubernetes", helm: "Helm",
    terraform: "Terraform", ansible: "Ansible", consul: "Consul",
    nginx: "Nginx", caddy: "Caddy", httpd: "Apache HTTPD",
    aws: "AWS", gcp: "Google Cloud", azure: "Azure",
    vercel: "Vercel", netlify: "Netlify", heroku: "Heroku",
    flyio: "Fly.io", cloudflare: "Cloudflare", digitalocean: "DigitalOcean",
    "github.actions": "GitHub Actions", "gitlab.ci": "GitLab CI",
    circleci: "CircleCI", jenkins: "Jenkins",
    jest: "Jest", playwright: "Playwright", cypressci: "Cypress",
    mochajs: "Mocha", vitest: "Vitest", phpunit: "PHPUnit",
    eslint: "ESLint", prettier: "Prettier", biomejs: "Biome",
    prisma: "Prisma", drizzleorm: "Drizzle ORM", knex: "Knex",
    gorm: "GORM", dieselrs: "Diesel",
    tailwindcss: "Tailwind CSS", materialui: "Material UI",
    chakraui: "Chakra UI", antd: "Ant Design", bootstrap: "Bootstrap",
    mantineui: "Mantine", daisyui: "DaisyUI", headlessui: "Headless UI",
    stripe: "Stripe", paypal: "PayPal", paddle: "Paddle",
    auth0: "Auth0", clerk: "Clerk", firebase: "Firebase",
    supabase: "Supabase", openai: "OpenAI", anthropic: "Anthropic",
    datadog: "Datadog", sentry: "Sentry", grafana: "Grafana",
    newrelic: "New Relic", posthog: "PostHog", mixpanel: "Mixpanel",
    npm: "npm", pnpm: "pnpm", yarn: "Yarn", bunsh: "Bun",
    cargo: "Cargo", poetry: "Poetry", pipenv: "Pipenv",
    vite: "Vite", esbuild: "esbuild", webpack: "Webpack",
    parceljs: "Parcel", babel: "Babel", storybook: "Storybook",
    astro: "Astro", gatsby: "Gatsby", hugo: "Hugo", jekyll: "Jekyll",
    electron: "Electron", capacitorjs: "Capacitor", ionic: "Ionic",
    "apache_kafka": "Kafka", "apache_spark": "Spark", nats: "NATS",
    rabbitmq: "RabbitMQ", celery: "Celery", bullmq: "BullMQ",
    html: "HTML", css: "CSS", scss: "SCSS", sass: "Sass",
    graphql: "GraphQL", grpc: "gRPC", openapi: "OpenAPI",
    htmx: "HTMX", alpinejs: "Alpine.js", litjs: "Lit",
    pinecone: "Pinecone", chromadb: "ChromaDB", milvusdb: "Milvus",
    huggingface: "Hugging Face", gradio: "Gradio", ollama: "Ollama",
    lucideicons: "Lucide Icons", heroicons: "Heroicons",
    fontawesome: "Font Awesome", materialdesignicons: "Material Icons",
};

// ── Tech type categories ──────────────────────────────

const TYPE_META: Record<string, { emoji: string; label: string; order: number }> = {
    language: { emoji: "🖥️", label: "Languages", order: 1 },
    runtime: { emoji: "⚡", label: "Runtimes", order: 2 },
    framework: { emoji: "🔧", label: "Frameworks & Libraries", order: 3 },
    ui_framework: { emoji: "🎨", label: "UI Frameworks", order: 4 },
    ui: { emoji: "🎨", label: "UI Libraries", order: 5 },
    db: { emoji: "🗄️", label: "Databases", order: 6 },
    orm: { emoji: "📊", label: "ORMs & Data", order: 7 },
    cloud: { emoji: "☁️", label: "Cloud & Infrastructure", order: 8 },
    hosting: { emoji: "🌐", label: "Hosting & Deployment", order: 9 },
    iac: { emoji: "🏗️", label: "Infrastructure as Code", order: 10 },
    ci: { emoji: "🔄", label: "CI/CD", order: 11 },
    test: { emoji: "🧪", label: "Testing", order: 12 },
    linter: { emoji: "📝", label: "Linters & Formatters", order: 13 },
    tool: { emoji: "🔨", label: "Tools & Build", order: 14 },
    builder: { emoji: "📦", label: "Bundlers", order: 15 },
    package_manager: { emoji: "📦", label: "Package Managers", order: 16 },
    monitoring: { emoji: "📈", label: "Monitoring & Analytics", order: 17 },
    analytics: { emoji: "📊", label: "Analytics", order: 18 },
    security: { emoji: "🔐", label: "Security", order: 19 },
    auth: { emoji: "🔑", label: "Authentication", order: 20 },
    payment: { emoji: "💳", label: "Payments", order: 21 },
    messaging: { emoji: "📨", label: "Messaging & Queues", order: 22 },
    queue: { emoji: "📨", label: "Queues", order: 23 },
    ai: { emoji: "🤖", label: "AI & ML", order: 24 },
    cms: { emoji: "📝", label: "CMS", order: 25 },
    ssg: { emoji: "📄", label: "Static Site Generators", order: 26 },
    communication: { emoji: "💬", label: "Communication", order: 27 },
    notification: { emoji: "🔔", label: "Notifications", order: 28 },
    storage: { emoji: "💾", label: "Storage", order: 29 },
    network: { emoji: "🌐", label: "Networking", order: 30 },
    saas: { emoji: "🔗", label: "SaaS", order: 31 },
    iconset: { emoji: "🎯", label: "Icon Sets", order: 32 },
    validation: { emoji: "✅", label: "Validation", order: 33 },
    app: { emoji: "📱", label: "Applications", order: 34 },
    automation: { emoji: "🤖", label: "Automation", order: 35 },
    collaboration: { emoji: "🤝", label: "Collaboration", order: 36 },
    crm: { emoji: "📋", label: "CRM", order: 37 },
    etl: { emoji: "🔄", label: "ETL & Data Pipelines", order: 38 },
    maps: { emoji: "🗺️", label: "Maps", order: 39 },
    api: { emoji: "🔌", label: "APIs", order: 40 },
};

// ── Clone helper ──────────────────────────────────────

async function cloneForStackAnalysis(url: string): Promise<string> {
    const tmpDir = mkdtempSync(join(tmpdir(), "pinger-stack-"));
    const proc = Bun.spawn(
        ["git", "clone", "--depth", "1", "--single-branch", url, tmpDir],
        { stdout: "pipe", stderr: "pipe" }
    );
    const exitCode = await proc.exited;
    if (exitCode !== 0) {
        const stderr = await new Response(proc.stderr).text();
        rmSync(tmpDir, { recursive: true, force: true });
        throw new Error(`Git clone failed: ${stderr.slice(0, 200)}`);
    }
    return tmpDir;
}

// ── Main analyser function ────────────────────────────

export async function analyzeStack(
    repoUrl: string,
    onStatus?: (msg: string) => void,
): Promise<StackAnalysisResult> {
    let tmpDir = "";

    try {
        // 1. Clone
        onStatus?.("Cloning repository for stack analysis...");
        tmpDir = await cloneForStackAnalysis(repoUrl);

        // 2. Run analyser
        onStatus?.("Running stack analysis (700+ tech rules)...");

        // Dynamic import to handle ESM module loading
        const { analyser, FSProvider, flatten } = await import("@specfy/stack-analyser");
        // Load all detection rules
        await import("@specfy/stack-analyser/dist/autoload");

        const result = await analyser({
            provider: new FSProvider({ path: tmpDir }),
        });
        const flat = flatten(result);
        const json = flat.toJson();

        // 3. Transform
        onStatus?.("Processing stack analysis results...");
        return transformResult(json);

    } finally {
        // 4. Cleanup
        if (tmpDir) {
            try { rmSync(tmpDir, { recursive: true, force: true }); } catch { }
        }
    }
}

// ── Transform AnalyserJson → StackAnalysisResult ──────

function transformResult(json: any): StackAnalysisResult {
    const allTechs = new Map<string, TechItem>();
    const allDeps: DepItem[] = [];
    const allLanguages: Record<string, number> = {};
    const allLicenses = new Set<string>();
    const components: ComponentItem[] = [];

    // Process root + all childs
    const nodes = [json, ...(json.childs || [])];

    for (const node of nodes) {
        // Collect techs
        for (const techKey of (node.techs || [])) {
            if (!allTechs.has(techKey)) {
                allTechs.set(techKey, {
                    key: techKey,
                    name: TECH_NAMES[techKey] || prettifyTechName(techKey),
                    type: "tool", // Will be enriched later from rules
                    source: (node.path || [])[0],
                });
            }
        }

        // If the node itself is a tech (like postgresql, redis)
        if (node.tech && !allTechs.has(node.tech)) {
            allTechs.set(node.tech, {
                key: node.tech,
                name: TECH_NAMES[node.tech] || prettifyTechName(node.tech),
                type: "saas",
                source: (node.path || [])[0],
            });
        }

        // Collect deps
        for (const dep of (node.dependencies || [])) {
            const [ecosystem, name, version] = Array.isArray(dep)
                ? dep
                : [dep.ecosystem || "unknown", dep.name || "", dep.version || ""];

            allDeps.push({ ecosystem, name, version });

            // Try to enrich tech version from dep
            const techKey = findTechKeyForDep(name);
            if (techKey && allTechs.has(techKey) && version) {
                const existing = allTechs.get(techKey)!;
                if (!existing.version) {
                    existing.version = version;
                }
            }
        }

        // Collect languages
        for (const [lang, count] of Object.entries(node.languages || {})) {
            allLanguages[lang] = (allLanguages[lang] || 0) + (count as number);
        }

        // Collect licenses
        for (const lic of (node.licenses || [])) {
            allLicenses.add(lic);
        }

        // Build component
        if (node.name && node.name !== json.name) {
            components.push({
                id: node.id || "",
                name: node.name,
                path: Array.isArray(node.path) ? node.path : [],
                tech: node.tech || null,
                techs: Array.isArray(node.techs) ? node.techs : [],
                languages: node.languages || {},
                dependencies: (node.dependencies || []).map((d: any) => {
                    const [eco, n, v] = Array.isArray(d) ? d : ["unknown", "", ""];
                    return { ecosystem: eco, name: n, version: v };
                }),
                licenses: Array.isArray(node.licenses) ? node.licenses : [],
            });
        }
    }

    return {
        techs: Array.from(allTechs.values()),
        dependencies: deduplicateDeps(allDeps),
        languages: allLanguages,
        licenses: Array.from(allLicenses),
        components,
        raw_component_count: nodes.length,
    };
}

// ── Helpers ───────────────────────────────────────────

function prettifyTechName(key: string): string {
    // "cloudflare.workers" → "Cloudflare Workers"
    return key
        .split(/[._-]/)
        .map(s => s.charAt(0).toUpperCase() + s.slice(1))
        .join(" ");
}

function findTechKeyForDep(depName: string): string | null {
    const lower = depName.toLowerCase();
    // Common mappings
    const map: Record<string, string> = {
        react: "react", "react-dom": "react",
        typescript: "typescript", express: "express",
        fastify: "fastify", prisma: "prisma",
        eslint: "eslint", prettier: "prettier",
        jest: "jest", vitest: "vitest",
        vite: "vite", webpack: "webpack",
        tailwindcss: "tailwindcss",
        "next": "nextjs", "nuxt": "nuxtjs",
        django: "django", flask: "flask", fastapi: "fastapi",
        hono: "honojs",
    };
    return map[lower] || null;
}

function deduplicateDeps(deps: DepItem[]): DepItem[] {
    const seen = new Set<string>();
    return deps.filter(d => {
        const key = `${d.ecosystem}:${d.name}:${d.version}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

// Export type metadata for frontend
export { TYPE_META, TECH_NAMES };

CREATE TABLE "ServiceClients" (
	"Id" uuid PRIMARY KEY NOT NULL,
	"Name" varchar(120) NOT NULL,
	"Slug" varchar(64) NOT NULL,
	"KeyHash" varchar(64) NOT NULL,
	"KeyPrefix" varchar(32) NOT NULL,
	"Scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"IsActive" boolean DEFAULT true NOT NULL,
	"LastUsedAt" timestamp with time zone,
	"CreatedAt" timestamp with time zone DEFAULT now(),
	"UpdatedAt" timestamp with time zone DEFAULT now(),
	"IsDeleted" boolean DEFAULT false,
	CONSTRAINT "ServiceClients_KeyHash_unique" UNIQUE("KeyHash")
);
--> statement-breakpoint
CREATE TABLE "Widgets" (
	"Id" uuid PRIMARY KEY NOT NULL,
	"CreatedAt" timestamp with time zone DEFAULT now(),
	"UpdatedAt" timestamp with time zone DEFAULT now(),
	"IsDeleted" boolean DEFAULT false,
	"Name" varchar(64) NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ServiceClients_Slug_idx" ON "ServiceClients" USING btree ("Slug");
import { SQL } from 'bun'
import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL!, { max: 20 })
const native = new SQL(process.env.DATABASE_URL!, { max: 20 })
const headers = { 'x-powered-by': 'bench' }

const sum = (items: number[]) => {
	let total = 0
	for (const n of items) total += n
	return total
}

Bun.serve({
	port: Number(process.env.PORT),
	routes: {
		'/users/:id': {
			GET(req) {
				const name = new URL(req.url).searchParams.get('name')
				return Response.json(
					{ id: Number(req.params.id), name, tags: ['a', 'b'] },
					{ headers }
				)
			}
		},
		'/json': {
			async POST(req) {
				const body = (await req.json()) as { name: string; items: number[] }
				return Response.json(
					{ ok: true, name: body.name, total: sum(body.items) },
					{ headers }
				)
			}
		},
		'/db/:id': {
			async GET(req) {
				const rows =
					await sql`select id, name, email from users where id = ${Number(req.params.id)}`
				return Response.json(rows[0] ?? null, { headers })
			}
		},
		'/list/:id': {
			async GET(req) {
				const rows =
					await sql`select id, name, email, created_at from users where id >= ${Number(req.params.id)} order by id limit 20`
				return Response.json(rows, { headers })
			}
		},
		'/dbn/:id': {
			async GET(req) {
				const rows =
					await native`select id, name, email from users where id = ${Number(req.params.id)}`
				return Response.json(rows[0] ?? null, { headers })
			}
		},
		'/listn/:id': {
			async GET(req) {
				const rows =
					await native`select id, name, email, created_at from users where id >= ${Number(req.params.id)} order by id limit 20`
				return Response.json(rows, { headers })
			}
		}
	},
	fetch() {
		return new Response('not found', { status: 404 })
	}
})

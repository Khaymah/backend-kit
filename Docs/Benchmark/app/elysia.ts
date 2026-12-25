import { Elysia } from 'elysia'
import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL!, { max: 20 })

const sum = (items: number[]) => {
	let total = 0
	for (const n of items) total += n
	return total
}

new Elysia()
	.get('/users/:id', ({ params, query, set }) => {
		set.headers['x-powered-by'] = 'bench'
		return { id: Number(params.id), name: query.name ?? null, tags: ['a', 'b'] }
	})
	.post('/json', ({ body, set }) => {
		const input = body as { name: string; items: number[] }
		set.headers['x-powered-by'] = 'bench'
		return { ok: true, name: input.name, total: sum(input.items) }
	})
	.get('/db/:id', async ({ params, set }) => {
		const rows =
			await sql`select id, name, email from users where id = ${Number(params.id)}`
		set.headers['x-powered-by'] = 'bench'
		return rows[0] ?? { id: null }
	})
	.get('/list/:id', async ({ params, set }) => {
		const rows =
			await sql`select id, name, email, created_at from users where id >= ${Number(params.id)} order by id limit 20`
		set.headers['x-powered-by'] = 'bench'
		return [...rows]
	})
	.listen(Number(process.env.PORT))

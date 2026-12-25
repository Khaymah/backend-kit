import { SQL } from 'bun'
import { Hono } from 'hono'
import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL!, { max: 20 })
const native = new SQL(process.env.DATABASE_URL!, { max: 20 })

const sum = (items: number[]) => {
	let total = 0
	for (const n of items) total += n
	return total
}

const app = new Hono()

app.get('/users/:id', (c) => {
	c.header('x-powered-by', 'bench')
	return c.json({
		id: Number(c.req.param('id')),
		name: c.req.query('name') ?? null,
		tags: ['a', 'b']
	})
})

app.post('/json', async (c) => {
	const body = await c.req.json<{ name: string; items: number[] }>()
	c.header('x-powered-by', 'bench')
	return c.json({ ok: true, name: body.name, total: sum(body.items) })
})

app.get('/db/:id', async (c) => {
	const rows =
		await sql`select id, name, email from users where id = ${Number(c.req.param('id'))}`
	c.header('x-powered-by', 'bench')
	return c.json(rows[0] ?? null)
})

app.get('/list/:id', async (c) => {
	const rows =
		await sql`select id, name, email, created_at from users where id >= ${Number(c.req.param('id'))} order by id limit 20`
	c.header('x-powered-by', 'bench')
	return c.json(rows)
})

app.get('/dbn/:id', async (c) => {
	const rows =
		await native`select id, name, email from users where id = ${Number(c.req.param('id'))}`
	c.header('x-powered-by', 'bench')
	return c.json(rows[0] ?? null)
})

app.get('/listn/:id', async (c) => {
	const rows =
		await native`select id, name, email, created_at from users where id >= ${Number(c.req.param('id'))} order by id limit 20`
	c.header('x-powered-by', 'bench')
	return c.json(rows)
})

export default { port: Number(process.env.PORT), fetch: app.fetch }

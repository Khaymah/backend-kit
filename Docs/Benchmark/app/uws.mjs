import postgres from 'postgres'
import uWS from 'uWebSockets.js'

const sql = postgres(process.env.DATABASE_URL, { max: 20 })

const sum = (items) => {
	let total = 0
	for (const n of items) total += n
	return total
}

const send = (res, payload) => {
	res.cork(() => {
		res
			.writeHeader('content-type', 'application/json')
			.writeHeader('x-powered-by', 'bench')
			.end(JSON.stringify(payload))
	})
}

uWS
	.App()
	.get('/users/:id', (res, req) => {
		const id = Number(req.getParameter(0))
		const name = req.getQuery('name') ?? null
		send(res, { id, name, tags: ['a', 'b'] })
	})
	.post('/json', (res) => {
		let buffered
		let aborted = false
		res.onAborted(() => {
			aborted = true
		})
		res.onData((chunk, isLast) => {
			const part = Buffer.from(chunk)
			if (!isLast) {
				buffered = buffered
					? Buffer.concat([buffered, part])
					: Buffer.concat([part])
				return
			}
			if (aborted) return
			const raw = buffered ? Buffer.concat([buffered, part]) : part
			const body = JSON.parse(raw.toString())
			send(res, { ok: true, name: body.name, total: sum(body.items) })
		})
	})
	.get('/db/:id', (res, req) => {
		const id = Number(req.getParameter(0))
		let aborted = false
		res.onAborted(() => {
			aborted = true
		})
		sql`select id, name, email from users where id = ${id}`.then((rows) => {
			if (aborted) return
			send(res, rows[0] ?? null)
		})
	})
	.get('/list/:id', (res, req) => {
		const id = Number(req.getParameter(0))
		let aborted = false
		res.onAborted(() => {
			aborted = true
		})
		sql`select id, name, email, created_at from users where id >= ${id} order by id limit 20`.then(
			(rows) => {
				if (aborted) return
				send(res, rows)
			}
		)
	})
	.listen('127.0.0.1', Number(process.env.PORT), (socket) => {
		if (!socket) process.exit(1)
	})

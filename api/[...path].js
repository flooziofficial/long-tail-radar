export default async function handler(req, res) {
  const key = process.env.COINGECKO_API_KEY
  if (!key) {
    res.status(500).json({ error: 'Server key is not set.' })
    return
  }
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'GET only.' })
    return
  }

  const path = [].concat(req.query.path || []).join('/')

  // Only allow onchain data, so nobody can use your key for other things
  if (!path.startsWith('onchain/')) {
    res.status(403).json({ error: 'Not allowed.' })
    return
  }

  const params = new URLSearchParams(req.query)
  params.delete('path')
  const qs = params.toString()
  const url = 'https://pro-api.coingecko.com/api/v3/' + path + (qs ? '?' + qs : '')

  try {
    const r = await fetch(url, { headers: { 'x-cg-pro-api-key': key } })
    const body = await r.text()
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30')
    res.status(r.status).send(body)
  } catch {
    res.status(502).json({ error: 'Could not reach CoinGecko.' })
  }
}
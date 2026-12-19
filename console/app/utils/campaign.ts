export const UTM_FIELDS = ['source', 'medium', 'campaign', 'id', 'content', 'term'] as const
export type UtmField = typeof UTM_FIELDS[number]
export type CampaignInput = { destination: string } & Record<UtmField, string>
export type CampaignLink = { url: string; campaign: string; source: string; medium: string; createdAt: string }

export function buildCampaignUrl(input: CampaignInput) {
  const destination = input.destination.trim()
  if (!/^https?:\/\//i.test(destination) || destination.length > 2000) throw new Error('آدرس کامل یک صفحه با https:// یا http:// را وارد کن.')
  let url: URL
  try {
    url = new URL(destination)
  } catch {
    throw new Error('آدرس مقصد معتبر نیست.')
  }
  if (url.username || url.password) throw new Error('نام ورود یا رمز را از آدرس مقصد حذف کن.')

  if (!input.source.trim() || !input.medium.trim() || !input.campaign.trim()) {
    throw new Error('منبع، کانال و نام کمپین را وارد کن.')
  }
  for (const field of UTM_FIELDS) {
    const value = input[field].trim()
    if (value.length > 100) throw new Error('هر فیلد UTM حداکثر ۱۰۰ نویسه دارد.')
    if (value && (!/^[\p{L}\p{N} _./+\-]+$/u.test(value) || /\p{Nd}{6,}/u.test(value))) {
      throw new Error('در فیلدهای UTM از برچسب عمومی مثل winter-sale استفاده کن. اعداد طولانی و نشانی تماس را حذف کن.')
    }
    if (value) url.searchParams.set(`utm_${field}`, value)
    else url.searchParams.delete(`utm_${field}`)
  }
  return url.href
}

// 武汉门店固定使用东八区，不随部署主机的本地时区变化。
export const DAY = 86400000;
export const shopDate = date => new Date(Number(date) + 8 * 3600000).toISOString().slice(0, 10);
export const shopMonth = date => Number(shopDate(date).slice(5, 7));
export const shopYear = date => Number(shopDate(date).slice(0, 4));
export function expiresOn(date, days) {
  return new Date(shopDate(+date + days * DAY) + 'T23:59:59.999+08:00').toISOString();
}

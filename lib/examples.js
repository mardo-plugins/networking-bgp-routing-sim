export const examples = {
  bgp: [
    'bgp ownAS=64512',
    'prefix 203.0.113.0/24',
    'path West pref=150 aspath=64521,64560 med=40 metric=5 rid=10.0.0.2',
    'path North pref=150 aspath=64521,64560 med=20 metric=20 rid=10.0.0.3',
    'path East pref=150 aspath=64522,64560 med=80 metric=8 rid=10.0.0.4',
    'path Backup pref=90 aspath=64523 metric=2 rid=10.0.0.5',
    'path Loop pref=200 aspath=64524,64512 rid=10.0.0.6'
  ].join('\n'),
  ospf: [
    'ospf source=Core ref=1000',
    'link Core North bandwidth=100',
    'link Core South cost=10',
    'link North Edge cost=4',
    'link South Edge cost=4 reverse=9',
    'link North South cost=12',
    'link Edge Lab cost=5',
    'router Spare'
  ].join('\n'),
  stp: [
    'stp mode=rstp',
    'switch Core priority=4096 mac=02:00:00:00:00:01',
    'switch East mac=02:00:00:00:00:02',
    'switch West mac=02:00:00:00:00:03',
    'switch Lab mac=02:00:00:00:00:04',
    'switch Media mac=02:00:00:00:00:05',
    'link Core East cost=4',
    'link Core West cost=4',
    'link East West cost=4',
    'link East Lab cost=19',
    'link West Media cost=19',
    'link Lab Media cost=19'
  ].join('\n')
}

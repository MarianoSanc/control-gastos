export class Global {
  //public static URL = 'http://' + window.location.host + '/'; // produccion
  // public static URL: string = 'http://192.168.1.200:81/';

  public static URLXml: string = window.location.host.includes('192.168.1')
    ? 'http://192.168.1.201:81/xml_cfdi/api/'
    : 'http://26.187.160.72:81/xml_cfdi/api/';
  public static URLRequisicion: string = window.location.host.includes(
    '192.168.1',
  )
    ? 'http://192.168.1.201:81/requisiciones/api/'
    : 'http://26.187.160.72:81/requisiciones/api/';
  public static URLViatico: string = window.location.host.includes('192.168.1')
    ? 'http://192.168.1.201:81/viaticos/api/'
    : 'http://26.187.160.72:81/viaticos/api/';
  public static URL: string = window.location.host.includes('192.168.1')
    ? 'http://192.168.1.200:81/'
    : 'http://26.110.177.38:81/';
}

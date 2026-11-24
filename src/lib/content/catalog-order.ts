/**
 * The works of the artists' PDF catalog, by code, in the catalog's order. A work's place here is
 * its catalog number, which is also how its small catalog photos are named (assets/catalog).
 *
 * The sheet's "Publicar" tab reads this list too (tools/sheet-publisher), to know which works
 * may show with only their catalog photos, so keep it a plain list of codes.
 */
export const CATALOG_ORDER: readonly string[] = [
	'guijarro',
	'salto-al-vacio',
	'impronta-humana',
	'supraconciencia',
	'rectangulo-inconcluso',
	'desde-el-centro-del-ser',
	'duna-banada-en-peltre',
	'avance-sostenido',
	'equilibrio-sutil',
	'expansion-de-un-silencio',
	'resplandor-circular',
	'dimensiones-de-un-plano',
	'reencause',
	'brotar-desde-adentro',
	'pliegue-de-un-ovalo',
	'imaginarios',
	'testigo-de-una-fiel-compania',
	'libre-expresion',
	'mismo-origen',
	'recorrido-infinito',
	'redireccion-de-un-trazo',
	'paso-del-tiempo',
	'infinito',
	'refugio-de-un-pliegue',
	'doble-piel',
	'tres-trazos',
	'retorno-a-su-origen',
	'un-gesto-suave',
	'dar-es-recibir',
	'intersecciones',
	'perspectivas',
	'cause',
	'equilibrio-silencioso',
	'simbiosis'
];

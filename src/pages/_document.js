import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    /*
      Sin traducción automática. El traductor del navegador sustituye los nodos
      de texto que React gestiona; en el siguiente repintado React no los
      encuentra y la pantalla entera puede caer en "Algo salió mal". Se
      reproduce, por ejemplo, al pulsar "Guardar Salida".
    */
    <Html lang="es" translate="no">
      <Head>
        <meta name="google" content="notranslate" />
      </Head>
      <body className="antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}

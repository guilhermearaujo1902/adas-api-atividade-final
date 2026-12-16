# Trabalho final: Clube da maratona

API de séries do clube. Um recurso só, salvo no banco.

A página deste repositório (`index.html`) consome o CRUD e os três métodos da maratona. Suba a API em `http://localhost:8080` e abra o arquivo no navegador. A página lê `GET /series` e separa a fila, o palco e os créditos pelo `status`. Ela não chama os endpoints de estudo.

O que está em **Para estudar em casa** não entra na entrega.

Base: `http://localhost:8080`

## Antes de começar

- Java 21, Maven, Spring Boot, Spring Web e Spring Data JPA.
- A série é uma entidade. O acesso ao banco passa por um repository. A service aplica as regras e chama o repository.
- O `id` é gerado pelo banco no `POST` e não muda.
- Comece o roteiro com a tabela vazia, para o primeiro id ser `1`.
- No Postman: Body → raw → JSON, header `Content-Type: application/json`.
- Na classe da controller:

```java
@RestController
@RequestMapping("/series")
@CrossOrigin
public class SerieController {
```

Para a mensagem de erro aparecer no Postman, no `application.properties`:

```properties
server.port=8080
server.error.include-message=always
```

## A série

| Campo | Tipo | Quem define | Regra |
|---|---|---|---|
| `id` | número | banco | gerado no `POST`, não muda |
| `titulo` | texto | quem chama | obrigatório, único |
| `genero` | texto | quem chama | obrigatório |
| `quantidadeEpisodios` | número | quem chama | obrigatório, maior que zero |
| `episodio` | número | service | nasce `0`; só muda em "próximo episódio" |
| `status` | texto | service | nasce `QUERO_VER` |

Os únicos valores de `status` são `QUERO_VER`, `MARATONANDO` e `CONCLUIDA`.

Exemplo de uma série recém-cadastrada:

```json
{
  "id": 1,
  "titulo": "Wandinha",
  "genero": "Suspense",
  "quantidadeEpisodios": 8,
  "episodio": 0,
  "status": "QUERO_VER"
}
```

JSON com esses nomes de campo. `titulo` e `genero` vêm sem espaço nas pontas (`trim`). A comparação de título ignora maiúsculas e minúsculas.

### Regras

- Só uma série fica `MARATONANDO`.
- Ao começar outra, a que estava maratonando volta para `QUERO_VER`. O episódio dela fica como está.
- Chegou no final quando `episodio` é igual a `quantidadeEpisodios`.
- `proximo-episodio` não passa da quantidade. No último episódio, a próxima chamada responde **400**.
- Só avança episódio quem está `MARATONANDO`. Só conclui quem está `MARATONANDO` e já chegou no final.
- Série `CONCLUIDA` não começa, não avança e não conclui de novo: responda **400**.
- `PUT` altera título, gênero e quantidade de episódios. Não altera `id`, `episodio` nem `status`.
- A quantidade nova não pode ser menor que o `episodio` atual.
- No `POST` e no `PUT`, `id`, `episodio` e `status` enviados no JSON são ignorados.

### Erros

| Situação | Status | Mensagem |
|---|---|---|
| `titulo` vazio ou ausente | 400 | `Título obrigatório` |
| `genero` vazio ou ausente | 400 | `Gênero obrigatório` |
| quantidade ausente ou menor que 1 | 400 | `Quantidade de episódios deve ser maior que zero` |
| quantidade menor que o episódio atual | 400 | `Quantidade de episódios não pode ser menor que o episódio atual` |
| título já cadastrado em outra série | 409 | `Série já cadastrada` |
| `id` que não existe | 404 | `Série não encontrada` |
| começar a que já está maratonando | 400 | `Série já está maratonando` |
| agir sobre uma concluída | 400 | `Série já está concluída` |
| avançar quem não está maratonando | 400 | `Só é possível avançar o episódio da série que está maratonando` |
| avançar quem já está no último episódio | 400 | `A série já chegou no último episódio` |
| concluir quem não está maratonando | 400 | `Só é possível concluir a série que está maratonando` |
| concluir antes do último episódio | 400 | `A série ainda não chegou no último episódio` |

Lista sem itens responde **200** com `[]`.

---

## Obrigatório

| Método | URL | Função |
|---|---|---|
| GET | `/series` | lista todas |
| GET | `/series/{id}` | busca uma |
| POST | `/series` | cadastra |
| PUT | `/series/{id}` | edita título, gênero e quantidade de episódios |
| DELETE | `/series/{id}` | remove |
| PUT | `/series/{id}/comecar` | começa a maratona |
| POST | `/series/{id}/proximo-episodio` | soma 1 no episódio |
| PUT | `/series/{id}/concluir` | encerra a maratona |

### GET `/series`

Lista tudo, na ordem de cadastro (`id` crescente).

- **200**: array de séries. Vazio: `[]`.

### GET `/series/{id}`

- **200**: a série.
- **404**: id inexistente.

### POST `/series`

Corpo:

```json
{
  "titulo": "Wandinha",
  "genero": "Suspense",
  "quantidadeEpisodios": 8
}
```

- **201**: a série criada, com `id`, `episodio: 0` e `status: "QUERO_VER"`.
- **400**: título ou gênero vazio, ou quantidade menor que 1.
- **409**: já existe série com esse título.

### PUT `/series/{id}`

Corpo:

```json
{
  "titulo": "Wandinha",
  "genero": "Fantasia",
  "quantidadeEpisodios": 8
}
```

- **200**: a série com título, gênero e quantidade novos. `episodio` e `status` permanecem.
- **400**: título ou gênero vazio, quantidade menor que 1, ou quantidade menor que o episódio atual.
- **404**: id inexistente.
- **409**: o título novo pertence a outra série.

### DELETE `/series/{id}`

- **204**: removida, sem corpo.
- **404**: id inexistente.

### PUT `/series/{id}/comecar`

Sem corpo.

A série passa para `MARATONANDO`. Se outra estava maratonando, essa outra volta para `QUERO_VER` e conserva o episódio.

- **200**: a série que acabou de começar.
- **400**: ela já está `MARATONANDO`, ou já está `CONCLUIDA`.
- **404**: id inexistente.

### POST `/series/{id}/proximo-episodio`

Sem corpo. Soma 1 em `episodio`, até chegar em `quantidadeEpisodios`.

- **200**: a série, com o episódio novo.
- **400**: a série não está `MARATONANDO`, ou `episodio` já é igual à quantidade.
- **404**: id inexistente.

### PUT `/series/{id}/concluir`

Sem corpo. O `status` vai para `CONCLUIDA`. O episódio não muda.

Só conclui se `episodio` já for igual a `quantidadeEpisodios`.

- **200**: a série concluída.
- **400**: ela não está `MARATONANDO`, ou ainda não chegou no último episódio.
- **404**: id inexistente.

### Roteiro

Comece com a tabela vazia e faça na ordem. Os ids abaixo são 1 e 2. No fim, reinicie a aplicação e chame `GET /series` de novo: o que ficou salvo continua no banco.

1. `POST /series` com Wandinha / Suspense / 8 episódios.
2. `POST /series` com Round 6 / Suspense / 1 episódio.
3. `GET /series`: as duas, episódio 0, `QUERO_VER`.
4. `GET /series/1`: Wandinha.
5. `PUT /series/1` mudando o gênero para Fantasia, quantidade 8.
6. `PUT /series/1/comecar`: Wandinha fica `MARATONANDO`.
7. `POST /series/1/proximo-episodio`: episódio 1.
8. `PUT /series/1/concluir`: 400, ainda não chegou no episódio 8.
9. `PUT /series/2/comecar`: Round 6 vai para `MARATONANDO`; Wandinha volta para `QUERO_VER` no episódio 1.
10. `POST /series/2/proximo-episodio`: episódio 1, igual à quantidade.
11. `POST /series/2/proximo-episodio`: 400, já chegou no último.
12. `PUT /series/2/concluir`: Round 6 fica `CONCLUIDA`.
13. `PUT /series/2/comecar`: 400.
14. `DELETE /series/1`: 204. `GET /series` mostra só Round 6.

---

## Para estudar em casa

Não entra na entrega. Quando o obrigatório estiver pronto, experimente no Postman.

Declare esses caminhos fixos **antes** de `/{id}`.

- `GET /series/buscar?titulo=wan`: séries cujo título contém o texto. Sem o parâmetro, responda 400.
- `GET /series/genero/Suspense`: filtra pelo gênero, sem diferenciar maiúsculas. Nenhum resultado: `[]`.
- `GET /series/quero-ver`, `GET /series/maratonando` e `GET /series/concluidas`: separam a lista pelo `status`.
- `GET /series/quero-ver/quantidade`: devolve `{ "quantidade": 1 }`, contando só quem está em `QUERO_VER`.
- `GET /series/mais-avancada`: a série com o maior `episodio`. Empate: a de menor `id`. Lista vazia: 404.

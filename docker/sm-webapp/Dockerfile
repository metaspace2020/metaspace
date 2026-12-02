FROM node:26.13.1-alpine

# Node 26 images ship neither yarn nor Corepack. Install yarn 1 as the node:24 image provided it (/opt/yarn-v<ver>).
ARG YARN_VERSION=1.22.22
ARG YARN_SHA256=88268464199d1611fcf73ce9c0a6c4d44c7d5363682720d8506f6508addf36a0
RUN wget -q -O /tmp/yarn.tar.gz "https://github.com/yarnpkg/yarn/releases/download/v${YARN_VERSION}/yarn-v${YARN_VERSION}.tar.gz" \
 && echo "${YARN_SHA256}  /tmp/yarn.tar.gz" | sha256sum -c - \
 && tar -xzf /tmp/yarn.tar.gz -C /opt && rm /tmp/yarn.tar.gz \
 && ln -s /opt/yarn-v${YARN_VERSION}/bin/yarn /usr/local/bin/yarn \
 && ln -s /opt/yarn-v${YARN_VERSION}/bin/yarnpkg /usr/local/bin/yarnpkg

# Node 25+ defines Web Storage globals; its localStorage (undefined without --localstorage-file) hides jsdom's in
# vitest. Keep the Node 24 state (no Web Storage globals) with the flag Node documents.
ENV NODE_OPTIONS=--no-experimental-webstorage

RUN apk add --no-cache --virtual .gyp python3 make g++
RUN apk add --no-cache git netcat-openbsd
RUN yarn global add nodemon

WORKDIR /opt/dev/metaspace/metaspace/webapp

ENTRYPOINT [ ]
CMD [ "/sm-webapp/docker-entrypoint.sh" ]

FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN apk add --no-cache openssh-client procps
# Note: procps for 'free' command if we want to debug, although we use /proc/meminfo or free usually.
# Actually node can read /proc/meminfo easily but 'free' is simpler to parse if we exec.

# Initialize project if package.json doesn't exist yet (for first run, though we will write it)
# We will actually COPY package.json, so we assume it exists.
# Let's just create a basic one if we don't have it in the build context yet? 
# No, I should write the package.json as well.

RUN npm install --production

COPY . .
RUN chmod +x entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./entrypoint.sh"]
CMD ["node", "server.js"]

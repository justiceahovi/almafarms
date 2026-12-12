# Same major version as the database, so pg_dump always matches.
FROM postgres:17-alpine
RUN apk add --no-cache age rclone
COPY backup.sh /usr/local/bin/backup
COPY restore-test.sh /usr/local/bin/restore-test
RUN chmod +x /usr/local/bin/backup /usr/local/bin/restore-test \
  && echo '15 2 * * * /usr/local/bin/backup > /proc/1/fd/1 2>&1' > /etc/crontabs/root
# 02:15 UTC every night, which is also 02:15 in Ghana.
ENTRYPOINT ["crond", "-f", "-l", "8"]
